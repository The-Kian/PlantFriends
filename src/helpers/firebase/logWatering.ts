import { IUserPlant } from "@/constants/IPlant";
import { PlantWrite, previousFields } from "@/helpers/firebase/plantWrites";
import { plantDisplayName } from "@/helpers/plants/plantDisplayName";
import { calculateNextWateringDate } from "@/helpers/plants/wateringCalculations";

export interface PlantToWater {
  plant: IUserPlant;
  /** 0 for an as-needed plant, which gets no due date and no reminder. */
  frequencyDays: number;
}

/**
 * What to write when someone waters plants. They all get the same `now`, which
 * is how the server knows to send housemates one message for the group
 * (wateringGroup in functions/notifications.js).
 */
export function wateringWrites(
  plants: PlantToWater[],
  waterer: { uid: string; displayName: string | null },
  now: number = Date.now()
): PlantWrite[] {
  return plants.map(({ plant, frequencyDays }) => ({
    plantId: plant.id,
    plantName: plantDisplayName(plant),
    previous: previousFields(plant),
    watering: { id: String(now), at: now, by: waterer.uid },
    written: {
      last_watered_date: now,
      next_watering_date:
        frequencyDays > 0
          ? calculateNextWateringDate(now, frequencyDays)
          : null,
      last_watered_by: waterer.uid,
      last_watered_by_name: waterer.displayName,
      snoozed_until: null,
      snoozed_by: null,
    },
  }));
}
