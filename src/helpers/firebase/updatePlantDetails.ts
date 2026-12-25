import { getFirestore, updateDoc } from "@react-native-firebase/firestore";

import { IUserPlant } from "@/constants/IPlant";
import { plantDoc } from "@/helpers/firebase/householdPaths";
import { queuedWrite } from "@/helpers/firebase/queuedWrite";
import { PlantChanges } from "@/helpers/plants/plantEdits";

/**
 * Saves an edit to a household plant. Writes only the fields that changed, so
 * a housemate's watering or sharing change made at the same time is kept.
 */
async function updatePlantDetails(
  householdId: string,
  plant: IUserPlant,
  changes: PlantChanges
): Promise<IUserPlant> {
  const data: PlantChanges & { slug?: string } = { ...changes };
  if (changes.custom_name !== undefined) {
    // Same as saveUserPlantToFirebase: the nickname, or else the base name.
    data.slug = (
      changes.custom_name.trim() ||
      plant.custom_attributes?.name ||
      ""
    ).toLowerCase();
  }

  await queuedWrite(
    updateDoc(plantDoc(getFirestore(), householdId, plant.id), data),
    "Update plant"
  );
  return { ...plant, ...changes };
}

export default updatePlantDetails;
