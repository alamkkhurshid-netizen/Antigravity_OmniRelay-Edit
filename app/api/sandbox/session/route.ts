import { NextResponse } from "next/server";
import { getClientIp, hashIdentity } from "@/lib/sandbox/demo-engine";
import { issueSignedEngagementToken } from "@/lib/sandbox/engagement";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ipHash = hashIdentity("ip", getClientIp(request));
  const session = issueSignedEngagementToken(ipHash);

  return NextResponse.json(
    {
      ok: true,
      ...session,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
