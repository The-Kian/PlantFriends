import { IUserPlant, IWatering } from "@/constants/IPlant";

/** Reads a stored entry, or null if it isn't one. */
export function parseWatering(id: string, data: unknown): IWatering | null {
  if (typeof data !== "object" || data === null) return null;
  const { at, by } = data as Record<string, unknown>;
  if (typeof at !== "number" || !Number.isFinite(at)) return null;
  return { id, at, by: typeof by === "string" ? by : null };
}

/**
 * Adds the plant's own last watering when the history doesn't have it: one from
 * before there was a history, or from an older build. The server files it once
 * the plant is watered again (filePreviousWatering in functions/waterings.js).
 *
 * @param hasMore whether older entries were left out of `waterings`.
 */
export function withLatestWatering(
  plant: IUserPlant,
  waterings: IWatering[],
  hasMore: boolean
): IWatering[] {
  const at = plant.last_watered_date;
  if (!at || waterings.some((watering) => watering.at === at)) {
    return waterings;
  }
  const oldest = waterings.at(-1);
  if (hasMore && oldest && at < oldest.at) return waterings;
  return [
    ...waterings,
    { id: String(at), at, by: plant.last_watered_by ?? null },
  ].sort((a, b) => b.at - a.at);
}

/**
 * A picked time with the current seconds. Pickers stop at minutes, and two
 * waterings with exactly the same time are one "Water all" to the server.
 */
export function withCurrentSeconds(
  picked: number,
  now: number = Date.now()
): number {
  const { floor } = Math;
  const minute = 60_000;
  return floor(picked / minute) * minute + (now % minute);
}

/** "Fri 26 Dec, 15:40", with the year when it isn't this one. */
export function formatWateringTime(
  { at, by }: IWatering,
  now: number = Date.now()
): string {
  const date = new Date(at);
  const isThisYear = date.getFullYear() === new Date(now).getFullYear();
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(isThisYear ? {} : { year: "numeric" }),
  });
  // With nobody's name on it, the time may be a guess from when the plant was
  // added ("About a week ago").
  if (!by) return `${weekday} ${day}`;
  const time = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${weekday} ${day}, ${time}`;
}
