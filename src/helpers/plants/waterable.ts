import { IPlant, IUserPlant, IUserPlantMerged } from "@/constants/IPlant";
import { canWaterPlant } from "@/helpers/plants/permissions";
import {
  getWateringFrequencyInDays,
  MILLIS_PER_DAY,
} from "@/helpers/plants/wateringCalculations";
import { getWateringProgress } from "@/helpers/plants/wateringProgress";

/**
 * How often to water a plant, in days (0 for as needed).
 *
 * When the species hasn't loaded (offline, say), the usual default could be far
 * off, and "Water all" would save it for many plants at once. So the plant's
 * last interval is used instead, unless a snooze stretched it.
 */
export function frequencyForWatering(
  plant: IUserPlant | IUserPlantMerged,
  species?: IPlant | null
): number {
  const merged: IUserPlantMerged = { ...species, ...plant };
  const speciesLoaded = Boolean(merged.name || merged.scientific_name);

  if (plant.custom_watering_schedule == null && !speciesLoaded) {
    const { last_watered_date: last, next_watering_date: next } = plant;
    if (last && next && next !== plant.snoozed_until) {
      const days = Math.round((next - last) / MILLIS_PER_DAY);
      if (days > 0) return days;
    }
  }

  return getWateringFrequencyInDays(
    plant.custom_watering_schedule,
    merged.watering_frequency,
    merged.scientific_name
  );
}

/**
 * The plants "Water all" covers: overdue, due today, or on a schedule with no
 * due date yet. Not snoozed or as-needed plants, or ones this person can't
 * water.
 */
export function plantsToWaterNow<T extends IUserPlant>(
  plants: T[],
  uid: string | undefined
): T[] {
  return plants.filter((plant) => {
    if (!canWaterPlant(plant, uid)) return false;
    const { daysUntil, frequencyInDays, snoozedUntil } =
      getWateringProgress(plant);
    if (snoozedUntil != null) return false;
    return daysUntil == null ? frequencyInDays > 0 : daysUntil <= 0;
  });
}
