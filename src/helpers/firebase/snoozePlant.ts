import { IUserPlant } from "@/constants/IPlant";
import { PlantWrite, previousFields } from "@/helpers/firebase/plantWrites";
import { plantDisplayName } from "@/helpers/plants/plantDisplayName";

/**
 * What to write to snooze a plant. The server plans the reminder from
 * `next_watering_date`; `snoozed_until` is only there so the app can say so.
 */
export function snoozeWrite(
  plant: IUserPlant,
  until: number,
  uid: string
): PlantWrite {
  return {
    plantId: plant.id,
    plantName: plantDisplayName(plant),
    previous: previousFields(plant),
    written: {
      next_watering_date: until,
      snoozed_until: until,
      snoozed_by: uid,
    },
  };
}
