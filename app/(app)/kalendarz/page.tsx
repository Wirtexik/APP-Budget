import { CalendarView } from "@/components/calendar/calendar-view";
import { Notice } from "@/components/glass/notice";
import { RetryButton } from "@/components/glass/retry-button";
import type { PageSearchParams } from "@/lib/search-params";
import { readCalendar } from "@/lib/server/calendar";

export default async function CalendarPage({ searchParams }: { searchParams: PageSearchParams }) {
  const { month, today, calendar } = await readCalendar(searchParams);
  if (calendar.error) {
    return (
      <Notice alert title="Nie udało się wczytać kalendarza" action={<RetryButton />}>
        {calendar.error}
      </Notice>
    );
  }
  return <CalendarView month={month} today={today} calendar={calendar} />;
}
