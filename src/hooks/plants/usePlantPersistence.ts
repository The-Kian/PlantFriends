import { FirebaseAuthTypes } from "@react-native-firebase/auth";

import { IHousehold, IUserPlant, IPlant } from "@/constants/IPlant";
import removeUserPlantFromFirebase from "@/helpers/firebase/removeUserPlantFromFirebase";
import savePlantToFirebase from "@/helpers/firebase/savePlantToFirebase";
import updatePlantDetails from "@/helpers/firebase/updatePlantDetails";
import { PlantChanges } from "@/helpers/plants/plantEdits";

const usePlantPersistence = (
  user: FirebaseAuthTypes.User | null,
  household: IHousehold | null
) => {
  const persistSavePlant = async (
    userPlant: IUserPlant,
    plant: IPlant
  ): Promise<IUserPlant | null> => {
    if (!user || !household) return null;
    const result = await savePlantToFirebase(userPlant, plant, user, household);
    return result ?? null;
  };

  const persistDeletePlant = async (userPlantId: string): Promise<boolean> => {
    if (!user || !household) return false;
    return await removeUserPlantFromFirebase(userPlantId, user, household.id);
  };

  const persistUpdatePlant = async (
    userPlant: IUserPlant,
    changes: PlantChanges
  ): Promise<IUserPlant | null> => {
    if (!user || !household) return null;
    return await updatePlantDetails(household.id, userPlant, changes);
  };

  return {
    persistSavePlant,
    persistDeletePlant,
    persistUpdatePlant,
  };
};

export default usePlantPersistence;
