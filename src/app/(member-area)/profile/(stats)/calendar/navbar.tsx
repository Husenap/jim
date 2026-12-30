import BackButton from "@/components/back-button";
import { useCalendarContext } from "@/components/calendar/calendar-context";
import { Button, ListBox, Select, Separator } from "@heroui/react";
import type { Selection } from "@react-types/shared";
import { ClipboardPlus, Flame, Hourglass, Moon } from "lucide-react";
import { DateTime } from "luxon";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";

export default function Navbar({
  category,
  setCategory,
}: {
  category: Selection;
  setCategory: (selection: Selection) => void;
}) {
  const router = useRouter();
  const { push } = router;
  const { calendarData, sickData } = useCalendarContext();

  // Restore the prefetch the replaced <Link> provided.
  useEffect(() => {
    router.prefetch("/profile/calendar/sick-leave");
  }, [router]);

  const combinedDays = useMemo(
    () => calendarData.concat(sickData),
    [calendarData, sickData],
  );

  const weekStreak = useMemo(() => {
    if (combinedDays.length === 0) return 0;

    // Create a Set of ISO week start dates that have at least one measurement
    const weeksWithData = new Set(
      combinedDays.map((date) => date.startOf("week").toISODate()),
    );

    let streak = 0;
    // Start from the current week (today's week)
    let currentWeek = DateTime.local().startOf("week");

    // Count consecutive weeks that have data
    while (weeksWithData.has(currentWeek.toISODate())) {
      ++streak;
      currentWeek = currentWeek.minus({ weeks: 1 });
    }

    return streak;
  }, [combinedDays]);

  const previousWeekStreak = useMemo(() => {
    if (combinedDays.length === 0) return 0;

    // Create a Set of ISO week start dates that have at least one measurement
    const weeksWithData = new Set(
      combinedDays.map((date) => date.startOf("week").toISODate()),
    );

    let streak = 0;
    // Start from the current week (today's week)
    let currentWeek = DateTime.local().startOf("week").minus({ weeks: 1 });

    // Count consecutive weeks that have data
    while (weeksWithData.has(currentWeek.toISODate())) {
      ++streak;
      currentWeek = currentWeek.minus({ weeks: 1 });
    }

    return streak;
  }, [combinedDays]);

  const restDays = useMemo(() => {
    if (calendarData.length === 0) return 0;

    // Create a Set of ISO day start dates that have at least one measurement
    const daysWithData = new Set(calendarData.map((date) => date.toISODate()));

    let days = 0;
    // Start from today
    let currentDay = DateTime.local().startOf("day");

    // Count consecutive days that have data
    while (!daysWithData.has(currentDay.toISODate())) {
      ++days;
      currentDay = currentDay.minus({ days: 1 });
    }

    return days;
  }, [calendarData]);

  // Single-select and always valued: fall back to "month" rather than
  // null/empty so the trigger never shows a placeholder.
  const firstCategory = category instanceof Set ? [...category][0] : undefined;
  const selectedRange =
    firstCategory === "month" ||
    firstCategory === "year" ||
    firstCategory === "multi-year"
      ? firstCategory
      : "month";

  return (
    <div className="-mx-2 flex flex-col">
      <div className="grid grid-cols-3 items-center px-2 py-3">
        <div>
          <BackButton />
        </div>

        <div className="mx-auto w-32">
          <Select
            aria-label="Calendar range"
            variant="secondary"
            selectionMode="single"
            isRequired
            value={selectedRange}
            onChange={(key) => {
              if (key === "month" || key === "year" || key === "multi-year") {
                setCategory(new Set([key]));
              }
            }}
          >
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                <ListBox.Item id="month" textValue="Month">
                  Month
                  <ListBox.ItemIndicator />
                </ListBox.Item>
                <ListBox.Item id="year" textValue="Year">
                  Year
                  <ListBox.ItemIndicator />
                </ListBox.Item>
                <ListBox.Item id="multi-year" textValue="Multi-year">
                  Multi-year
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              </ListBox>
            </Select.Popover>
          </Select>
        </div>

        <div className="flex justify-end">
          {calendarData.length !== 0 && (
            <Button
              onPress={() => push("/profile/calendar/sick-leave")}
              isIconOnly
              variant="ghost"
              aria-label="Log sick leave"
            >
              <ClipboardPlus />
            </Button>
          )}
        </div>
      </div>

      <Separator />

      <div className="flex items-center py-3">
        <div className="flex flex-1 justify-center gap-1">
          {previousWeekStreak !== 0 && weekStreak === 0 ? (
            <>
              <Hourglass className="text-orange-500" />
              <span>{previousWeekStreak} week streak</span>
            </>
          ) : weekStreak !== 0 ? (
            <>
              <Flame className="text-orange-500" />
              <span>{weekStreak} week streak</span>
            </>
          ) : (
            <>
              <Flame className="text-foreground/60" />
              <span>{weekStreak} week streak</span>
            </>
          )}
        </div>
        <Separator orientation="vertical" className="-my-3 h-12" />
        <div className="flex flex-1 justify-center gap-1">
          <Moon className="text-blue-500" />
          <span>
            {restDays} rest day{restDays === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {category instanceof Set && category.has("month") && (
        <>
          <Separator />
          <div className="py-1">
            <div className="grid grid-cols-7">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <span key={day} className="text-foreground/70 text-center">
                  {day}
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      <Separator />
    </div>
  );
}
