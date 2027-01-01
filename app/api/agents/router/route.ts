import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { createKnowledgeEmbedding, vectorLiteral } from "@/lib/rag-embeddings";
import { fetchWithGeminiFallback } from "@/lib/ai/model-resolver";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const gate = await requireClinicMember("member");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
    const { supabase, organization } = gate;

    const rl = checkRateLimit(`agent_router:${organization.id}`, 20, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ error: "Rate limit exceeded. Please wait." }, { status: 429 });
    }

    const { data: orgData } = await supabase
      .from("organizations")
      .select("premium_support_agent_active, name")
      .eq("id", organization.id)
      .single();

    const admin = createAdminClient();
    const supportAccess = await canRunAgentForOrg(admin, organization.id, "support_agent");
    if (!supportAccess.allowed) {
      const inactiveStatus = ["suspended", "cancelled", "expired"].includes(String(supportAccess.status || ""));
      return NextResponse.json(
        {
          success: false,
          error:
            supportAccess.reason ||
            "PRO Tier Required: The AI Support Lead is only available on eligible plans.",
        },
        { status: inactiveStatus ? 402 : 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      source?: string;
      event_type?: string;
      payload?: { message?: string; customer_phone?: string; patient_name?: string };
    };
    const ALLOWED_SOURCES = new Set(["whatsapp", "email", "web", "portal", "voice"]);
    const safeSource = ALLOWED_SOURCES.has(String(body.source || "").toLowerCase())
      ? String(body.source).toLowerCase()
      : "whatsapp";
    const userMessage = String(body.payload?.message ?? "").trim().slice(0, 4000);
    if (!userMessage) {
      return NextResponse.json({ error: "Message payload is required." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "GEMINI_API_KEY is not configured in production." },
        { status: 500 }
      );
    }

    let ragContext = "No relevant verified clinic knowledge documents found.";
    try {
      const embedding = await createKnowledgeEmbedding(userMessage, "QUESTION_ANSWERING");
      const { data: matchedDocs, error: ragErr } = await admin.rpc("match_rag_knowledge_chunks", {
        query_embedding: vectorLiteral(embedding),
        match_threshold: 0.55,
        match_count: 5,
        p_organization_id: organization.id,
      });
      if (ragErr) {
        console.error("[Router RAG] RPC error:", ragErr.message);
        return NextResponse.json({ error: "Clinic knowledge base unavailable. Please retry." }, { status: 503 });
      }

      if (matchedDocs && matchedDocs.length > 0) {
        ragContext = matchedDocs
          .map((doc: { title?: string; content?: string }) => `[${doc.title || "FAQ"}]: ${doc.content}`)
          .join("\n\n---\n\n");
      }
    } catch (ragErr) {
      console.error("[Router RAG] Vector lookup error:", ragErr);
      return NextResponse.json({ error: "Clinic knowledge base unavailable. Please retry." }, { status: 503 });
    }

    const safeEventType = String(body.event_type ?? "inquiry").replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 60) || "inquiry";
    const prompt = `
You are the Synthycon AI Customer Support & Care Coordinator for ${orgData?.name || "the clinic"}.
Analyze the incoming message and draft a polite, concise, non-diagnostic reply based STRICTLY on the verified clinic knowledge below. Do not diagnose or prescribe.

Verified Knowledge Base:
${ragContext}

Incoming Event (${safeSource} · ${safeEventType}):
<user_message>
${userMessage}
</user_message>

Return valid JSON only:
{
  "agent_role": "Customer Support",
  "proposed_action": "send_whatsapp_message",
  "draft_payload": {
    "text": "The reply message",
    "recipient_phone": "${body.payload?.customer_phone ?? ""}",
    "patient_name": "${body.payload?.patient_name ?? "Patient"}"
  }
}
`;

    const { response: llmRes } = await fetchWithGeminiFallback({
      apiKey,
      preferredModel: "gemini-2.5-flash",
      buildUrl: (m) =>
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
      body: {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      },
    });

    if (!llmRes?.ok) {
      return NextResponse.json({ error: "Support LLM request failed." }, { status: 502 });
    }

    const raw = await llmRes.json();
    const rawText = String(raw?.candidates?.[0]?.content?.parts?.[0]?.text || "{}");
    let aiDecision: {
      agent_role?: string;
      proposed_action?: string;
      draft_payload?: Record<string, unknown>;
    } = {};
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        aiDecision = parsed as typeof aiDecision;
      }
    } catch {
      return NextResponse.json({ error: "Support LLM returned malformed JSON." }, { status: 502 });
    }

    const ALLOWED_ROLES = new Set(["Customer Support"]);
    const ALLOWED_ACTIONS = new Set(["send_whatsapp_message"]);
    const safeRole = ALLOWED_ROLES.has(String(aiDecision.agent_role)) ? String(aiDecision.agent_role) : "Customer Support";
    const safeAction = ALLOWED_ACTIONS.has(String(aiDecision.proposed_action)) ? String(aiDecision.proposed_action) : "send_whatsapp_message";

    // Strict allowlist — never spread raw LLM draft_payload or let LLM override recipient_phone
    const safeDraftPayload = {
      text: String(aiDecision.draft_payload?.text ?? "").trim().slice(0, 2000),
      recipient_phone: String(body.payload?.customer_phone ?? "").trim(),
      patient_name: String(body.payload?.patient_name ?? "Patient").trim().slice(0, 120),
    };
    if (!safeDraftPayload.text) {
      return NextResponse.json({ error: "Support LLM produced an empty draft." }, { status: 502 });
    }

    const { error: insertErr } = await admin.from("ai_agent_drafts").insert({
      organization_id: organization.id,
      agent_role: safeRole,
      context_source: `${safeSource}:${Date.now()}`,
      proposed_action: safeAction,
      draft_payload: safeDraftPayload,
      impact_summary: {
        count: 1,
        category: "admin",
        headline: `Support draft for ${safeDraftPayload.patient_name || safeDraftPayload.recipient_phone || "patient"}`,
      },
      status: "pending_approval",
    });

    if (insertErr) {
      console.error("[Router] Draft insert failed:", insertErr.message);
      return NextResponse.json({ error: "Failed to queue support draft." }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: "Support AI queued RAG-grounded draft into Action Centre.",
    });
  } catch (error) {
    console.error("[Router] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Router error" },
      { status: 500 }
    );
  }
}
