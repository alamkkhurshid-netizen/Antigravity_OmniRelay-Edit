import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";
import { fetchWithGeminiFallback } from "@/lib/ai/model-resolver";

const COOKIE_NAME = "omnirelay_patient_session";
const HEADERS = { "Cache-Control": "no-store, max-age=0", "Referrer-Policy": "no-referrer" };

type ExtractedMedicine = {
  medicine_name: string;
  dosage: string;
  frequency: string;
  meal_timing: "before_meal" | "after_meal" | "any";
  schedule_times: string[];
  confidence: number;
  needs_verification: boolean;
  catalog_match?: string | null;
};

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

function readSessionToken(request: Request): string {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${COOKIE_NAME}=`));
  return match ? decodeURIComponent(match.slice(COOKIE_NAME.length + 1)) : "";
}

function defaultTimesFor(frequency: string, mealTiming: string): string[] {
  const f = frequency.toLowerCase();
  const isBefore = mealTiming === "before_meal";
  if (f.includes("1-1-1") || f.includes("tds") || f.includes("thrice")) {
    return isBefore ? ["07:30", "13:00", "19:30"] : ["08:30", "14:00", "20:30"];
  }
  if (f.includes("1-0-1") || f.includes("bd") || f.includes("twice")) {
    return isBefore ? ["07:30", "19:30"] : ["08:30", "20:30"];
  }
  if (f.includes("hs") || f.includes("night") || f.includes("0-0-1")) {
    return isBefore ? ["21:00"] : ["22:00"];
  }
  return isBefore ? ["07:30"] : ["08:30"];
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    image_base64?: string;
    mime_type?: string;
    demo?: boolean;
  };

  const token = readSessionToken(request);
  if (!body.demo && !/^[a-f0-9]{64}$/.test(token)) {
    return NextResponse.json({ error: "Session required." }, { status: 401, headers: HEADERS });
  }

  if (body.demo) {
    return NextResponse.json(
      {
        items: [
          {
            medicine_name: "Pantoprazole 40mg",
            dosage: "1 tab",
            frequency: "1-0-0 (OD)",
            meal_timing: "before_meal",
            schedule_times: ["07:30"],
            confidence: 0.94,
            needs_verification: false,
            catalog_match: "Pantoprazole 40mg",
          },
          {
            medicine_name: "Augmentin 625 Duo",
            dosage: "1 tab",
            frequency: "1-0-1 (BD)",
            meal_timing: "after_meal",
            schedule_times: ["08:30", "20:30"],
            confidence: 0.89,
            needs_verification: false,
            catalog_match: "Amoxycillin + Clavulanate 625mg",
          },
          {
            medicine_name: "Unclear handwritten syrup",
            dosage: "5 ml",
            frequency: "1-0-1",
            meal_timing: "after_meal",
            schedule_times: ["08:30", "20:30"],
            confidence: 0.42,
            needs_verification: true,
            catalog_match: null,
          },
        ] satisfies ExtractedMedicine[],
      },
      { headers: HEADERS }
    );
  }

  const rawBase64 = String(body.image_base64 ?? "").replace(/^data:[^;]+;base64,/, "").trim();
  const mimeType = String(body.mime_type || "image/jpeg");
  if (!rawBase64 || rawBase64.length < 100) {
    return NextResponse.json({ error: "Prescription image is required." }, { status: 400, headers: HEADERS });
  }

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!geminiKey) {
    return NextResponse.json(
      {
        items: [],
        error: "Vision scanner is not configured on this environment. Please upload Rx to clinic chat for verification.",
      },
      { status: 200, headers: HEADERS }
    );
  }

  const prompt = [
    "Extract prescribed medicines from this prescription image as strict JSON.",
    "Return ONLY a JSON array of objects with keys:",
    "medicine_name (string), dosage (string e.g. '1 tab'), frequency (string e.g. '1-0-1' or 'OD'),",
    "meal_timing ('before_meal' | 'after_meal' | 'any'), confidence (number 0.0 to 1.0).",
    "If handwriting for any line is unclear or ambiguous, set confidence below 0.65 rather than guessing.",
  ].join(" ");

  let extracted: ExtractedMedicine[] = [];
  try {
    const { response: resp } = await fetchWithGeminiFallback({
      apiKey: geminiKey,
      preferredModel: "gemini-flash-latest",
      buildUrl: (m) =>
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
      body: {
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: rawBase64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: "application/json" },
      },
    });

    if (resp?.ok) {
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
      const parsed = JSON.parse(rawText) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed)) {
        const admin = adminClient();
        for (const item of parsed) {
          const name = String(item.medicine_name ?? "").trim();
          if (!name) continue;
          const freq = String(item.frequency ?? "1-0-1");
          const meal =
            item.meal_timing === "before_meal" || item.meal_timing === "after_meal"
              ? item.meal_timing
              : "any";
          const conf = Math.min(1, Math.max(0, Number(item.confidence ?? 0.5)));

          let catalogMatch: string | null = null;
          if (admin && name.length >= 3) {
            const tokenWord = name.split(/\s+/)[0];
            const { data: cat } = await admin
              .from("medicine_catalog")
              .select("name")
              .ilike("name", `%${tokenWord}%`)
              .limit(1)
              .maybeSingle();
            if (cat?.name) catalogMatch = String(cat.name);
          }

          extracted.push({
            medicine_name: name,
            dosage: String(item.dosage ?? "1 dose"),
            frequency: freq,
            meal_timing: meal,
            schedule_times: defaultTimesFor(freq, meal),
            confidence: conf,
            needs_verification: conf < 0.75,
            catalog_match: catalogMatch,
          });
        }
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Could not read prescription image clearly. Please send to clinic for manual verification." },
      { status: 422, headers: HEADERS }
    );
  }

  return NextResponse.json({ items: extracted }, { headers: HEADERS });
}
