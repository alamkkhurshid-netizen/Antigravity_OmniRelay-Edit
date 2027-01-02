import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { fetchPeriodSummary } from "@/lib/reports/period-summary";
import { generateMonthlyReportHtml, generateMonthlyEmailSummary } from "@/lib/reports/monthly-summary";

export async function GET(request: Request) {
  const { supabase, user, organization, memberRole, isVisitingDoctorOnly } = await getWorkspace();

  if (!user || !organization) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const role = String(memberRole ?? "member").toLowerCase();
  const isAdminOrOwner = !isVisitingDoctorOnly && (role === "owner" || role === "admin");
  if (!isAdminOrOwner) {
    return NextResponse.json({ error: "Only clinic owners and admins can access executive reports." }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";
    const download = searchParams.get("download") === "1";
    const periodParam = searchParams.get("period");
    if (periodParam !== null && periodParam !== "weekly" && periodParam !== "monthly") {
      return NextResponse.json(
        { error: "Invalid period parameter. Use 'weekly' or 'monthly'." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const granularity: "weekly" | "monthly" = periodParam === "weekly" ? "weekly" : "monthly";
    const monthParam = searchParams.get("month");

    const summary = await fetchPeriodSummary({
      supabase,
      organizationId: organization.id,
      organizationName: organization.name,
      granularity,
      periodParam: monthParam,
    });

    if (format === "html") {
      const html = generateMonthlyReportHtml(summary.metrics, granularity);
      const safeSlug = summary.periodLabel.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 32) || "report";
      const disposition = download ? "attachment" : "inline";
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": `${disposition}; filename="synthycon-${granularity}-report-${safeSlug}.html"`,
        },
      });
    }

    const emailSummary = generateMonthlyEmailSummary(summary.metrics, granularity);
    return NextResponse.json(
      {
        ...summary,
        emailSummary,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[monthly-summary] report error:", err instanceof Error ? err.message : "unknown_error");
    return NextResponse.json(
      { error: "Executive report could not be generated right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
