import { IUserPlant } from "@/constants/IPlant";
import { calculateNextWateringDate } from "@/helpers/plants/wateringCalculations";

/** Answers to "When did you last water it?", with how many days ago that is. */
export const LAST_WATERED_OPTIONS: { label: string; daysAgo: number }[] = [
  { label: "Today", daysAgo: 0 },
  { label: "Yesterday", daysAgo: 1 },
  { label: "A few days ago", daysAgo: 3 },
  { label: "About a week ago", daysAgo: 7 },
  { label: "About two weeks ago", daysAgo: 14 },
];

/**
 * The watering dates a plant starts with when it's added. The server plans
 * reminders from `next_watering_date`, so a plant without one is never
 * reminded about.
 *
 * When the last watering isn't known (`daysAgo` null), the first reminder is
 * for tomorrow, so someone checks the plant soon. An as-needed plant
 * (`frequencyDays` 0) has no due date.
 */
export function firstWateringDates(
  daysAgo: number | null,
  frequencyDays: number,
  now: number = Date.now()
): Required<Pick<IUserPlant, "last_watered_date" | "next_watering_date">> {
  const lastWatered =
    daysAgo == null ? null : calculateNextWateringDate(now, -daysAgo);

  let nextWatering: number | null = null;
  if (frequencyDays > 0) {
    nextWatering =
      lastWatered == null
        ? calculateNextWateringDate(now, 1)
        : calculateNextWateringDate(lastWatered, frequencyDays);
  }

  return { last_watered_date: lastWatered, next_watering_date: nextWatering };
}
