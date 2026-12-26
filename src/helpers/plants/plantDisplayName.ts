import { IPlant, IUserPlant, IUserPlantMerged } from "@/constants/IPlant";

/** The nickname, or else the species. */
export function plantDisplayName(
  plant: IUserPlant | IUserPlantMerged,
  species?: IPlant | null
): string {
  const speciesName = "name" in plant ? plant.name : species?.name;
  return (
    plant.custom_name ||
    speciesName ||
    plant.custom_attributes?.name ||
    "Unnamed Plant"
  );
}
