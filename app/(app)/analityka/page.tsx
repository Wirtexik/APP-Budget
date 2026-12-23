import { AnalyticsBody } from "@/components/analytics/analytics-body";
import { MonthReport } from "@/components/analytics/month-report";
import { YearReport } from "@/components/analytics/year-report";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import { isYear, spanFromParams } from "@/lib/analytics";
import { readSearchParams, type PageSearchParams } from "@/lib/search-params";
import { loadMonthMoney, loadReport } from "@/lib/server/analytics";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

export default async function AnalyticsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const [session, params] = await Promise.all([requireSession(), readSearchParams(searchParams)]);
  const today = warsawToday();
  const span = spanFromParams(params, today);
  const [report, money] = await Promise.all([
    loadReport(session, span, today),
    isYear(span) ? null : loadMonthMoney(session, span, today),
  ]);

  if (report.error) {
    return (
      <Notice alert title="Nie udało się policzyć raportu" action={<RetryButton />}>
        {report.error}
      </Notice>
    );
  }
  return (
    <AnalyticsBody>
      {money ? (
        <MonthReport month={span} today={today} report={report} money={money} />
      ) : (
        <YearReport year={span} today={today} report={report} />
      )}
    </AnalyticsBody>
  );
}
