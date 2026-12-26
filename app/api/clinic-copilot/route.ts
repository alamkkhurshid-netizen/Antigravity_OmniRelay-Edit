import { NextResponse } from "next/server";
import { cleanEnvValue, fetchWithGeminiFallback } from "@/lib/ai/model-resolver";
import {
  COPILOT_TOOL_DECLARATIONS,
  executeCopilotTool,
  type CopilotPendingProposal,
} from "@/lib/copilot/clinic-tools";
import {
  DOCTOR_ALLOWED_ACTIONS,
  runQuickAction,
  todayIstDateKey,
  type QuickActionType,
} from "@/lib/quick-actions/engine";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

type ChatHistoryItem = { role?: string; text?: string };

const COPILOT_ALLOWED_EXECUTE_TYPES = new Set<QuickActionType>([
  "opd_delay",
  "emergency_leave",
  "clinic_closure",
  "substitute_doctor",
  "walk_in_token",
  "queue_nudge",
  "extra_slots_waitlist",
  "health_camp",
  "care_pass_blast",
]);

interface GeminiPart {
  text?: string;
  functionCall?: { name?: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: { result: unknown } };
}

interface GeminiContent {
  role: "user" | "model" | "function";
  parts: GeminiPart[];
}

export async function POST(request: Request) {
  try {
    const { organization, user, isVisitingDoctorOnly, doctorProfile, memberRole } = await getWorkspace();
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    if (!organization?.id) {
      return NextResponse.json({ error: "Clinic workspace not found." }, { status: 409 });
    }

    const admin = createAdminClient();
    const orgId = String(organization.id);
    const orgName = String(organization.name || "Clinic");
    const body = (await request.json().catch(() => ({}))) as {
      action?: "chat" | "confirm_execute";
      question?: string;
      history?: ChatHistoryItem[];
      proposal?: {
        actionType?: string;
        payload?: Record<string, unknown>;
        idempotencyKey?: string;
      };
    };

    // =========================================================================
    // BRANCH A: EXPLICIT USER CONFIRMATION TO EXECUTE STAGED ACTION
    // =========================================================================
    if (body.action === "confirm_execute") {
      if (memberRole === "viewer") {
        return NextResponse.json({ error: "Viewer role cannot execute clinic actions." }, { status: 403 });
      }
      const actionType = String(body.proposal?.actionType ?? "") as QuickActionType;
      if (!COPILOT_ALLOWED_EXECUTE_TYPES.has(actionType)) {
        return NextResponse.json({ error: "Unsupported Copilot execution action." }, { status: 400 });
      }
      if (isVisitingDoctorOnly && !DOCTOR_ALLOWED_ACTIONS.has(actionType)) {
        return NextResponse.json(
          { error: "Visiting doctors cannot run clinic-wide closures or admin broadcasts." },
          { status: 403 }
        );
      }

      const payload = {
        ...(body.proposal?.payload ?? {}),
        idempotencyKey:
          String(body.proposal?.idempotencyKey ?? "").trim() || `copilot_exec_${actionType}_${Date.now()}`,
      };

      const executed = await runQuickAction({
        admin,
        organizationId: orgId,
        organizationName: orgName,
        userId: user.id,
        isVisitingDoctorOnly,
        doctorProfileId: doctorProfile?.id ? String(doctorProfile.id) : null,
        actionType,
        mode: "execute",
        payload,
      });

      return NextResponse.json({ ok: executed.ok, result: executed });
    }

    // =========================================================================
    // BRANCH B: NATURAL LANGUAGE TEXT / VOICE COMMAND CHAT + TOOL CALLING
    // =========================================================================
    const question = String(body.question ?? "").trim();
    if (question.length < 2 || question.length > 1000) {
      return NextResponse.json({ error: "Ask a question between 2 and 1000 characters." }, { status: 400 });
    }

    const apiKey = cleanEnvValue(process.env.GEMINI_API_KEY, "GEMINI_API_KEY");
    if (!apiKey) {
      return NextResponse.json(
        { error: "Clinic Copilot requires GEMINI_API_KEY configuration." },
        { status: 503 }
      );
    }

    const historyContents: GeminiContent[] = (Array.isArray(body.history) ? body.history.slice(-6) : [])
      .map((item) => {
        const text = String(item.text ?? "").trim().slice(0, 800);
        if (!text) return null;
        return {
          role: item.role === "model" ? ("model" as const) : ("user" as const),
          parts: [{ text }],
        };
      })
      .filter((x): x is { role: "user" | "model"; parts: Array<{ text: string }> } => x !== null);

    const todayIst = todayIstDateKey();
    const systemPrompt =
      `You are Synthycon Clinic Copilot for "${orgName}" (IST date today: ${todayIst}).\n` +
      `Current authenticated actor role: ${isVisitingDoctorOnly ? "Visiting Doctor (chamber-scoped)" : `Clinic ${memberRole || "Staff"} (workspace-scoped)`}.\n\n` +
      `RULES:\n` +
      `1. You know everything about "${orgName}" ONLY by calling the provided live tools. Always call a tool before quoting patient counts, appointments, delays, doctors/branches/shifts, wallet balance, remaining voice minutes, monthly WhatsApp spend, vaccine cold-chain alerts, analytics KPIs, or Action Centre counts. Never invent numbers.\n` +
      `2. When asked "what should I improve" or analytics questions, call get_clinic_analytics_and_recommendations first and give concrete, quantified recommendations tailored to "${orgName}"'s real no-show rate, wait times, delivery rate, capacity utilization, and GEO/AEO score.\n` +
      `3. For multi-doctor hospitals (e.g., 10 doctors where "Doctor A wants to cancel today"), pass doctorNameOrId cleanly so ONLY that doctor's slots are modified while other doctors stay untouched. If asked to reassign patients between doctors, call propose_substitute_handover.\n` +
      `4. If the user commands an operational action (cancel appointments, leave, substitute doctor, OPD delay, extra slots, walk-in token, queue nudge, camp/care pass blast), call the corresponding propose_* tool. Explain the previewed counts clearly and tell the user to click "Confirm & Execute" on the confirmation card below. NEVER claim a mutation already ran during preview.\n` +
      `5. Never prescribe medicines, diagnose illnesses, or bypass Owner/Admin restrictions for financial/hospital-wide tools.\n` +
      `6. Keep responses clear, actionable, and natural for both text reading and voice playback (plain text, no # or * markdown clutter).`;

    const contents: GeminiContent[] = [
      ...historyContents,
      { role: "user", parts: [{ text: question }] },
    ];

    const actorCtx = {
      admin,
      organizationId: orgId,
      organizationName: orgName,
      userId: user.id,
      memberRole: memberRole ?? "member",
      isVisitingDoctorOnly,
      doctorProfileId: doctorProfile?.id ? String(doctorProfile.id) : null,
    };

    let pendingProposal: CopilotPendingProposal | undefined;
    const consultedTools: string[] = [];
    let finalText = "";

    for (let round = 0; round < 3; round++) {
      const { response: llmRes } = await fetchWithGeminiFallback({
        apiKey,
        preferredModel: "gemini-2.5-flash",
        buildUrl: (m) =>
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
        body: {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          tools: [{ functionDeclarations: COPILOT_TOOL_DECLARATIONS }],
          generationConfig: { temperature: 0.15, maxOutputTokens: 700 },
        },
      });

      if (!llmRes?.ok) {
        const errBody = await llmRes?.text().catch(() => "");
        console.error("[Clinic Copilot] Gemini error:", llmRes?.status, errBody?.slice(0, 200));
        return NextResponse.json(
          { error: "Clinic Copilot is temporarily unavailable. Please try again." },
          { status: 503 }
        );
      }

      const json = (await llmRes.json()) as {
        candidates?: Array<{
          content?: { parts?: GeminiPart[] };
        }>;
      };
      const parts = json.candidates?.[0]?.content?.parts ?? [];
      const fnCalls = parts.filter((p) => Boolean(p.functionCall?.name));
      const textChunk = parts
        .map((p) => p.text ?? "")
        .join("")
        .trim();

      if (fnCalls.length === 0) {
        finalText = textChunk;
        break;
      }

      contents.push({ role: "model", parts });

      const responseParts: GeminiPart[] = [];
      for (const callPart of fnCalls) {
        const fnName = String(callPart.functionCall?.name ?? "");
        const fnArgs = (callPart.functionCall?.args ?? {}) as Record<string, unknown>;
        consultedTools.push(fnName);

        const toolRes = await executeCopilotTool(actorCtx, fnName, fnArgs);
        if (toolRes.pendingProposal) {
          pendingProposal = toolRes.pendingProposal;
        }
        responseParts.push({
          functionResponse: {
            name: fnName,
            response: { result: toolRes.output },
          },
        });
      }
      contents.push({ role: "function", parts: responseParts });
    }

    if (!finalText && pendingProposal) {
      finalText = `Prepared preview for "${pendingProposal.title}": ${pendingProposal.preview.totalAffected} booking(s) impacted (${pendingProposal.preview.whatsappReady} WhatsApp ready, ${pendingProposal.preview.callbackNeededCount} phone callback). Review and click Confirm & Execute below.`;
    }

    return NextResponse.json({
      replyText: finalText || "Done inspecting clinic records.",
      pendingProposal: pendingProposal ?? null,
      consultedTools,
    });
  } catch (error) {
    console.error("[Clinic Copilot] Unhandled error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to run Clinic Copilot." },
      { status: 500 }
    );
  }
}
