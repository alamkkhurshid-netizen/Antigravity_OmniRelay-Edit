import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  aaravOnboardingSystemPrompt,
  guideContextForConversation,
  guideSystemPrompt,
} from "@/lib/omni-relay-guide";
import { retrieveAaravTrainingMatches } from "@/lib/aarav-training-150";
import { fetchWithGeminiFallback } from "@/lib/ai/model-resolver";

type ChatTurn = { role?: string; text?: string };
const encoder = new TextEncoder();
const publicIpHits = new Map<string, { count: number; resetAt: number }>();

function checkPublicRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = publicIpHits.get(ip);
  if (!entry || entry.resetAt <= now) {
    publicIpHits.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

function cleanTurn(value: ChatTurn) {
  const role = value.role === "model" ? "model" : "user";
  const text = String(value.text ?? "").trim().slice(0, 800);
  return text ? { role, parts: [{ text }] } : null;
}

function textFromGeminiEvent(value: unknown) {
  const record = value as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  return record.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
}

export async function POST(request: Request) {
  const { supabase } = await getWorkspace();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  if (!user && !checkPublicRateLimit(ip)) {
    return NextResponse.json({ error: "Too many support requests. Please wait a minute and retry." }, { status: 429 });
  }

  const payload = (await request.json().catch(() => ({}))) as {
    question?: string;
    pathname?: string;
    stepContext?: string;
    preferredLanguage?: "English" | "Hindi";
    history?: ChatTurn[];
  };
  const question = String(payload.question ?? "").trim();
  if (question.length < 2 || question.length > 800) {
    return NextResponse.json({ error: "Ask a question between 2 and 800 characters." }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Synthycon Guide is being configured. Add the Gemini API key to enable answers." },
      { status: 503 }
    );
  }

  const pathname = String(payload.pathname ?? "");
  const isOnboarding = pathname.startsWith("/onboarding");
  const history = Array.isArray(payload.history) ? payload.history.slice(-6).map(cleanTurn).filter(Boolean) : [];
  const guide = guideContextForConversation(
    pathname,
    question,
    Array.isArray(payload.history) ? payload.history.slice(-6) : []
  );

  let learnedEntries: Array<{ question_pattern: string; verified_answer: string }> = [];
  if (isOnboarding) {
    try {
      const admin = createAdminClient();
      const { data: kbRows } = await admin
        .from("onboarding_agent_kb")
        .select("question_pattern, verified_answer")
        .eq("status", "approved")
        .not("verified_answer", "is", null)
        .order("asked_count", { ascending: false })
        .limit(40);
      learnedEntries = (kbRows ?? []) as Array<{ question_pattern: string; verified_answer: string }>;
    } catch {
      // Non-blocking if migration pending
    }
  }

  const rawHistory = Array.isArray(payload.history) ? payload.history.slice(-6) : [];
  const stepContext = typeof payload.stepContext === "string" ? payload.stepContext.slice(0, 300) : undefined;
  const trainingEntries = isOnboarding
    ? retrieveAaravTrainingMatches({
        question,
        stepContext,
        history: rawHistory,
        limit: 8,
      })
    : [];

  const preferredLanguage = payload.preferredLanguage === "Hindi" ? "Hindi" : "English";

  const systemText = isOnboarding
    ? aaravOnboardingSystemPrompt({
        primary: guide.primary,
        related: guide.related,
        learnedEntries,
        trainingEntries,
        stepContext,
        preferredLanguage,
      })
    : guideSystemPrompt(guide.primary, guide.related);

  const contents = [...history, { role: "user", parts: [{ text: question }] }];

  const { response: upstream } = await fetchWithGeminiFallback({
    apiKey,
    preferredModel: "gemini-flash-latest",
    buildUrl: (m) =>
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:streamGenerateContent?alt=sse`,
    body: {
      systemInstruction: { parts: [{ text: systemText }] },
      contents,
      generationConfig: { temperature: 0.1, maxOutputTokens: 900 },
    },
  });

  if (!upstream?.ok || !upstream.body) {
    return NextResponse.json({ error: "Synthycon Guide is temporarily unavailable. Please try again." }, { status: 503 });
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullReply = "";

  const emitEvents = (controller: ReadableStreamDefaultController<Uint8Array>, final = false) => {
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = final ? "" : (events.pop() ?? "");
    for (const event of final ? events.filter(Boolean) : events) {
      for (const rawLine of event.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        try {
          const text = textFromGeminiEvent(JSON.parse(line.slice(5).trim()));
          if (text) {
            fullReply += text;
            const visible = text.replaceAll("[[ESCALATE_GAP]]", "");
            if (visible) {
              controller.enqueue(encoder.encode(visible));
            }
          }
        } catch {
          /* Ignore malformed upstream event. */
        }
      }
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        emitEvents(controller, true);
        if (isOnboarding && user?.id && fullReply.includes("[[ESCALATE_GAP]]")) {
          try {
            const admin = createAdminClient();
            await admin.from("onboarding_agent_kb").insert({
              question_pattern: question.slice(0, 500),
              step_id: typeof payload.stepContext === "string" ? payload.stepContext.slice(0, 80) : "onboarding",
              status: "gap_pending",
              sample_user_phone: user?.phone || user?.email || null,
            });
          } catch (gapErr) {
            console.warn("[OmniRelay Guide] Non-blocking knowledge gap capture failed:", gapErr);
          }
        }
        controller.close();
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      emitEvents(controller);
    },
    cancel() {
      void reader.cancel();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
