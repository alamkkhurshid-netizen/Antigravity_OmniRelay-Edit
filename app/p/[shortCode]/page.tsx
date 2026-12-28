import type { Metadata } from "next";
import { ShortLinkClient } from "./short-link-client";

export const metadata: Metadata = {
  title: "Open Booking Card — Synthycon",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ShortLinkPage({
  params,
}: {
  params: Promise<{ shortCode: string }>;
}) {
  const { shortCode } = await params;
  return <ShortLinkClient shortCode={shortCode} />;
}
