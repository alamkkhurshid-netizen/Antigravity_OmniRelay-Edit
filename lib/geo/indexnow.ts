/**
 * Pings Bing / IndexNow whenever clinic timings, holidays, doctors, or prep FAQs change
 * so ChatGPT/Copilot (powered heavily by Bing index) re-crawls fresh clinic entity pages fast.
 */
export async function notifyIndexNow(paths: string[]): Promise<{ ok: boolean; status?: number; skipped?: string }> {
  const indexNowKey = process.env.INDEXNOW_KEY?.trim();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");

  if (!indexNowKey) {
    return { ok: false, skipped: "INDEXNOW_KEY not configured" };
  }

  const host = new URL(siteUrl).host;
  const urlList = Array.from(
    new Set(
      paths
        .filter(Boolean)
        .map((p) => (p.startsWith("http") ? p : `${siteUrl}${p.startsWith("/") ? p : `/${p}`}`))
    )
  ).slice(0, 100);

  if (urlList.length === 0) {
    return { ok: false, skipped: "No URLs provided" };
  }

  try {
    const resp = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key: indexNowKey,
        keyLocation: `${siteUrl}/indexnow-verify.txt`,
        urlList,
      }),
    });
    return { ok: resp.ok, status: resp.status };
  } catch {
    return { ok: false, skipped: "Network request failed" };
  }
}
