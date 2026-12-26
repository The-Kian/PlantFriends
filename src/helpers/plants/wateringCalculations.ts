// Threshold and time constants to avoid magic numbers
export const MILLIS_PER_DAY = 1000 * 60 * 60 * 24;
export const SOON_THRESHOLD_DAYS = 3; // within 3 days is considered "soon"

/**
 * A `custom_watering_schedule` of 0 means "as needed": the person checks the
 * soil themselves, so there is no due date and no reminder. Null means no
 * schedule was chosen, and the species' own frequency (or a week) is used.
 */
export const AS_NEEDED = 0;

/** For species with no watering data that aren't in DROUGHT_TOLERANT_GENERA. */
export const DEFAULT_WATERING_DAYS = 7;

/** For species with no watering data that store water. */
export const DROUGHT_TOLERANT_WATERING_DAYS = 14;

// Desert cacti, succulents and other houseplants that rot when watered every
// week. Trefle's search results carry no watering data, so without this a
// cactus gets the same weekly default as a fern. Forest cacti (Schlumbergera,
// Rhipsalis) are left out on purpose: they like more water.
const DROUGHT_TOLERANT_GENERA = new Set([
  "adenium",
  "aeonium",
  "agave",
  "aloe",
  "astrophytum",
  "beaucarnea",
  "cereus",
  "cotyledon",
  "crassula",
  "dracaena",
  "echeveria",
  "echinocactus",
  "echinopsis",
  "ferocactus",
  "gasteria",
  "graptopetalum",
  "gymnocalycium",
  "haworthia",
  "haworthiopsis",
  "kalanchoe",
  "lithops",
  "mammillaria",
  "opuntia",
  "pachyphytum",
  "parodia",
  "rebutia",
  "sansevieria",
  "sedum",
  "sempervivum",
  "zamioculcas",
]);

export type WateringUrgency = "overdue" | "urgent" | "soon" | "ok";

export interface WateringStatus {
  message: string;
  urgency: WateringUrgency;
}

export function calculateNextWateringDate(
  lastWatered: number,
  frequencyDays: number
): number {
  const nextDate = new Date(lastWatered);
  nextDate.setDate(nextDate.getDate() + frequencyDays);
  return nextDate.getTime();
}

/**
 * Computes days until the next watering using the device's local timezone.
 * Both "today" and the target date are normalized to local midnight.
 *
 * Timezone note:
 * - Using local time aligns with user expectations but can shift if the user travels.
 * - For a timezone-agnostic approach, normalize to UTC midnight instead.
 */
export function getDaysUntilWatering(nextWateringDate: number): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const nextDate = new Date(nextWateringDate);
  nextDate.setHours(0, 0, 0, 0);

  const diffTime = nextDate.getTime() - today.getTime();
  // Round, not ceil: across a clock change a day is 23 or 25 hours, and
  // ceil would turn 2.04 days into 3.
  const diffDays = Math.round(diffTime / MILLIS_PER_DAY);

  return diffDays;
}

export function getWateringStatus(daysUntil: number): WateringStatus {
  if (daysUntil < 0) {
    const overdueDays = Math.abs(daysUntil);
    return {
      message: `Overdue by ${overdueDays} day${overdueDays === 1 ? "" : "s"}`,
      urgency: "overdue",
    };
  }

  if (daysUntil === 0) {
    return {
      message: "Water today!",
      urgency: "urgent",
    };
  }

  if (daysUntil === 1) {
    return {
      message: "Water tomorrow",
      urgency: "urgent",
    };
  }

  if (daysUntil <= SOON_THRESHOLD_DAYS) {
    return {
      message: `Water in ${daysUntil} days`,
      urgency: "soon",
    };
  }

  return {
    message: `Water in ${daysUntil} days`,
    urgency: "ok",
  };
}

/**
 * Get watering frequency in days from custom schedule or base frequency
 * Priority: customSchedule > baseFrequency > a default for the species' genus
 *
 * @param customSchedule - Custom schedule in days (number)
 * @param baseFrequency - Base watering frequency from plant data
 * @param scientificNames - Used to pick the default when there's no frequency
 * @returns Frequency in days, or 0 (AS_NEEDED) when there is no schedule
 */
export function getWateringFrequencyInDays(
  customSchedule?: number | null,
  baseFrequency?: number | null,
  scientificNames?: string[] | null
): number {
  if (customSchedule === AS_NEEDED) {
    return AS_NEEDED;
  }

  // Priority 1: Use custom schedule if provided
  if (customSchedule != null && customSchedule > 0) {
    return customSchedule;
  }

  // Priority 2: Use base frequency if provided
  if (baseFrequency != null && baseFrequency > 0) {
    return baseFrequency;
  }

  // Priority 3: No data, so go by what kind of plant it is
  const isDroughtTolerant = (scientificNames ?? []).some((name) =>
    DROUGHT_TOLERANT_GENERA.has(name.trim().split(/\s+/)[0].toLowerCase())
  );
  return isDroughtTolerant
    ? DROUGHT_TOLERANT_WATERING_DAYS
    : DEFAULT_WATERING_DAYS;
}
