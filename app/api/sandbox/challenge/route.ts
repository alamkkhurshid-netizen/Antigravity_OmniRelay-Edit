import { NextResponse } from "next/server";
import { createHumanChallenge } from "@/lib/sandbox/demo-engine";

export async function GET() {
  const challenge = createHumanChallenge();
  return NextResponse.json(
    {
      token: challenge.token,
      question: challenge.question,
      turnstileSiteKey: challenge.turnstileSiteKey,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
