import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { fetchPeriodSummary } from "@/lib/reports/period-summary";
import { generateMonthlyReportHtml, generateMonthlyEmailSummary } from "@/lib/reports/monthly-summary";

export async function GET(request: Request) {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !organization) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";
    const monthParam = searchParams.get("month");

    const summary = await fetchPeriodSummary({
      supabase,
      organizationId: organization.id,
      organizationName: organization.name,
      granularity: "monthly",
      periodParam: monthParam,
    });

    if (format === "html") {
      const html = generateMonthlyReportHtml(summary.metrics);
      const safeSlug = summary.periodLabel.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 32) || "report";
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": `inline; filename="synthycon-report-${safeSlug}.html"`,
        },
      });
    }

    const emailSummary = generateMonthlyEmailSummary(summary.metrics);
    return NextResponse.json({
      ...summary,
      emailSummary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Monthly summary report could not be generated." },
      { status: 500 }
    );
  }
}
