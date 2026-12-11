import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export type KoyalVoiceItem = {
  voice_id: string;
  name: string;
  language: string;
  gender: string;
  description?: string;
  sample_url?: string | null;
};

const FALLBACK_VOICES: KoyalVoiceItem[] = [
  { voice_id: "3gVUACyDS3ibtu8qPruB", name: "Prerna", language: "English (India)", gender: "Female", description: "Female Indian voice. Speaks English." },
  { voice_id: "34AUgJTL9p1TL099Mc7E", name: "Karan", language: "English (India)", gender: "Male", description: "Male Indian voice. Speaks English." },
  { voice_id: "6uWzc4xFj31t4jNJUaED", name: "Meera", language: "Hindi, English (India)", gender: "Female", description: "Female Indian voice. Speaks Hindi and English." },
  { voice_id: "4YwYWODqig98puWmLYRz", name: "Kathir", language: "Tamil, English (India)", gender: "Male", description: "Male Indian voice. Speaks Tamil and English." },
  { voice_id: "0isEP1KMeZPsGSP5qj2A", name: "Poppy", language: "English (UK)", gender: "Female", description: "Female voice with a British accent." },
];

export async function GET() {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const authId = process.env.PLIVO_AUTH_ID?.trim();
    const authToken = process.env.PLIVO_AUTH_TOKEN?.trim();

    let voices: KoyalVoiceItem[] = FALLBACK_VOICES;
    let source: "plivo_live" | "fallback" = "fallback";

    if (authId && authToken) {
      try {
        const basic = Buffer.from(`${authId}:${authToken}`).toString("base64");
        const res = await fetch(`https://api.plivo.com/v1/Account/${authId}/TTS/Voices/?limit=50`, {
          headers: { Authorization: `Basic ${basic}` },
          cache: "no-store",
        });
        if (res.ok) {
          const body = (await res.json()) as Record<string, any>;
          const list = Array.isArray(body?.voices)
            ? body.voices
            : Array.isArray(body?.objects)
            ? body.objects
            : [];
          if (list.length > 0) {
            voices = list.map((v: any) => ({
              voice_id: String(v.voice_id || v.id || ""),
              name: String(v.name || v.voice_name || "Voice"),
              language: Array.isArray(v.languages)
                ? v.languages.join(", ")
                : String(v.language || "English (India)"),
              gender: String(v.gender || "Neutral"),
              description: v.description ? String(v.description) : undefined,
              sample_url: v.sample_url || v.audio_sample_url || null,
            })).filter((v: KoyalVoiceItem) => v.voice_id.length > 0);
            source = "plivo_live";
          }
        }
      } catch (err) {
        console.warn("[KOYAL_VOICES] Live fetch failed, using fallback list:", err);
      }
    }

    const { data: cfg } = await supabase
      .from("voice_agent_configs")
      .select("voice_id")
      .eq("org_id", organization.id)
      .maybeSingle();

    return NextResponse.json({
      voices,
      source,
      current_voice_id: cfg?.voice_id || null,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to load voices." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { voice_id?: string };
    const voiceId = String(body.voice_id ?? "").trim();
    if (!voiceId) {
      return NextResponse.json({ error: "voice_id is required." }, { status: 400 });
    }

    const { error } = await supabase
      .from("voice_agent_configs")
      .upsert(
        {
          org_id: organization.id,
          clinic_name: organization.name || "Clinic",
          voice_id: voiceId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "org_id" }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, voice_id: voiceId });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to save voice." }, { status: 500 });
  }
}
