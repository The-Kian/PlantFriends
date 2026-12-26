import { IUserPlant } from "@/constants/IPlant";
import { getDaysUntilWatering } from "@/helpers/plants/wateringCalculations";

/** The furthest a plant can be snoozed. Longer gaps belong in its schedule. */
export const MAX_SNOOZE_DAYS = 14;
/** When the quick choices end: "Tomorrow" is tomorrow at 09:00. */
const QUICK_SNOOZE_HOUR = 9;
/** The server sends no reminders from 21:00 to 08:00 (functions/notifyAt.js). */
const QUIET_FROM_HOUR = 21;
const QUIET_UNTIL_HOUR = 8;

/**
 * When a plant's snooze ends, or null if it isn't snoozed. Watering or editing
 * a plant moves `next_watering_date`, which ends the snooze even if an older
 * build that doesn't know about snoozing did it.
 */
export function snoozeEnd(
  plant: Pick<IUserPlant, "snoozed_until" | "next_watering_date">,
  now: number = Date.now()
): number | null {
  const until = plant.snoozed_until;
  return until != null && until === plant.next_watering_date && until > now
    ? until
    : null;
}

/** 09:00, this many days from now. */
export function quickSnooze(days: number, now: number = Date.now()): number {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  return date.setHours(QUICK_SNOOZE_HOUR, 0, 0, 0);
}

/** The end of the last day a plant can be snoozed until. */
export function latestSnooze(now: number = Date.now()): number {
  const date = new Date(now);
  date.setDate(date.getDate() + MAX_SNOOZE_DAYS);
  return date.setHours(23, 59, 59, 999);
}

export function isValidSnooze(
  until: number,
  now: number = Date.now()
): boolean {
  return until > now && until <= latestSnooze(now);
}

/** True when a reminder for this time would wait until 08:00. */
export function isInQuietHours(until: number): boolean {
  const hour = new Date(until).getHours();
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
}

/** "today 18:00", "tomorrow 09:00", "Sat 18:00" or "Sat 9 Jan 18:00". */
export function formatSnoozeEnd(until: number): string {
  const date = new Date(until);
  const time = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const days = getDaysUntilWatering(until);
  if (days === 0) return `today ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  if (days < 7) return `${weekday} ${time}`;
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
  return `${weekday} ${day} ${time}`;
}

/** "Snoozed until Sat 18:00", with "by Sam" when a housemate did it. */
export function snoozeMessage(until: number, by?: string | null): string {
  const message = `Snoozed until ${formatSnoozeEnd(until)}`;
  return by ? `${message} by ${by}` : message;
}
