import { IPlant, IUserPlant } from "@/constants/IPlant";
import { firstWateringDates } from "@/helpers/plants/firstWatering";
import {
  AS_NEEDED,
  calculateNextWateringDate,
  getWateringFrequencyInDays,
} from "@/helpers/plants/wateringCalculations";

const EDIT_FORM_FIELDS = [
  "custom_name",
  "custom_notes",
  "date_added",
  "houseLocation",
  "custom_watering_schedule",
  "reminders_enabled",
] as const satisfies readonly (keyof IUserPlant)[];

export type PlantChanges = Partial<
  Pick<IUserPlant, (typeof EDIT_FORM_FIELDS)[number] | "next_watering_date">
>;

/**
 * What the edit form changed, and nothing else, so saving doesn't undo
 * something a housemate changed while the form was open.
 *
 * A new schedule also moves the due date, which is what the server plans the
 * reminder from. That uses `current` (the plant as it is now), because someone
 * may have watered it since the form opened.
 */
export function plantChanges(
  opened: IUserPlant,
  edited: IUserPlant,
  current: IUserPlant,
  species: IPlant | null
): PlantChanges {
  const changes: PlantChanges = Object.fromEntries(
    EDIT_FORM_FIELDS.filter(
      (field) => edited[field] !== undefined && edited[field] !== opened[field]
    ).map((field) => [field, edited[field]])
  );

  if ("custom_watering_schedule" in changes) {
    changes.next_watering_date = nextWateringDate(
      current,
      getWateringFrequencyInDays(
        changes.custom_watering_schedule,
        species?.watering_frequency,
        species?.scientific_name
      )
    );
  }

  return changes;
}

function nextWateringDate(
  plant: IUserPlant,
  frequencyDays: number
): number | null {
  if (frequencyDays === AS_NEEDED) return null;
  if (plant.last_watered_date) {
    return calculateNextWateringDate(plant.last_watered_date, frequencyDays);
  }
  // Never watered: keep the first check that's planned, or plan one.
  return (
    plant.next_watering_date ??
    firstWateringDates(null, frequencyDays).next_watering_date
  );
}
