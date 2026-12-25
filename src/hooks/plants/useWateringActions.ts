import { useCallback, useContext } from "react";
import { useDispatch } from "react-redux";

import { Alert } from "react-native";

import { IPlant, IUserPlant } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { useHousehold } from "@/context/household/HouseholdProvider";
import { useUndo } from "@/context/undo/UndoProvider";
import { wateringWrites } from "@/helpers/firebase/logWatering";
import { snoozeWrite } from "@/helpers/firebase/snoozePlant";
import { displayNameFor } from "@/helpers/household/setupHousehold";
import { canWaterPlant } from "@/helpers/plants/permissions";
import { plantDisplayName } from "@/helpers/plants/plantDisplayName";
import { formatSnoozeEnd } from "@/helpers/plants/snooze";
import { frequencyForWatering } from "@/helpers/plants/waterable";
import { updatePlant } from "@/store/userPlantsSlice";

/**
 * Watering and snoozing from anywhere in the app. Each action shows on screen
 * at once and can be undone from the bar.
 */
export function useWateringActions() {
  const { user } = useContext(AuthContext);
  const { household } = useHousehold();
  const { perform } = useUndo();
  const dispatch = useDispatch();

  const isReady = Boolean(user && household);
  const waterPlants = useCallback(
    (plants: IUserPlant[], species?: IPlant | null) => {
      if (!user || !isReady) {
        Alert.alert("Error", "You must be logged in to log watering");
        return;
      }

      const writes = wateringWrites(
        plants.map((plant) => ({
          plant,
          frequencyDays: frequencyForWatering(plant, species),
        })),
        { uid: user.uid, displayName: displayNameFor(user) }
      );
      const accepted = perform({
        kind: "watered",
        label:
          plants.length === 1
            ? `Watered ${plantDisplayName(plants[0], species)}`
            : `Watered ${plants.length} plants`,
        writes,
      });
      if (!accepted) return;
      plants.forEach((plant, i) =>
        dispatch(updatePlant({ ...plant, ...writes[i].written }))
      );
    },
    [user, isReady, dispatch, perform]
  );

  const water = useCallback(
    (plant: IUserPlant, species?: IPlant | null) =>
      waterPlants([plant], species),
    [waterPlants]
  );
  const waterAll = useCallback(
    (plants: IUserPlant[]) => waterPlants(plants),
    [waterPlants]
  );
  const uid = user?.uid;
  const snooze = useCallback(
    (plant: IUserPlant, until: number) => {
      if (!uid || !isReady) return;
      const write = snoozeWrite(plant, until, uid);
      const accepted = perform({
        kind: "snoozed",
        label: `Snoozed ${plantDisplayName(plant)} until ${formatSnoozeEnd(until)}`,
        writes: [write],
      });
      if (accepted) dispatch(updatePlant({ ...plant, ...write.written }));
    },
    [uid, isReady, dispatch, perform]
  );
  const canWater = useCallback(
    (plant: IUserPlant) => canWaterPlant(plant, uid),
    [uid]
  );

  return { water, waterAll, snooze, canWater };
}
