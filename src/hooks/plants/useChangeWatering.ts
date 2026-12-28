import { useContext, useRef, useState } from "react";

import { IUserPlant, IWatering } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { useHousehold } from "@/context/household/HouseholdProvider";
import { isOfflineError } from "@/helpers/errors/friendlyErrors";
import {
  addPastWatering,
  changeWatering,
} from "@/helpers/firebase/changeWatering";
import { frequencyForWatering } from "@/helpers/plants/waterable";
import { recordHandledError } from "@/services/CrashReporting";

/** Corrects a plant's watering history, and says how that went. */
export function useChangeWatering(plant: IUserPlant) {
  const { user } = useContext(AuthContext);
  const { household, memberName } = useHousehold();
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // State would only stop a second tap after a render.
  const saving = useRef(false);

  /** Runs one change at a time. Resolves to whether it was saved. */
  const save = async (work: () => Promise<boolean>): Promise<boolean> => {
    if (saving.current) return false;
    saving.current = true;
    setIsSaving(true);
    setProblem(null);
    try {
      const saved = await work();
      if (!saved) {
        setProblem("This plant has just changed. Check it and try again.");
      }
      return saved;
    } catch (error) {
      if (isOfflineError(error)) {
        setProblem("You need a connection to change the history.");
      } else {
        recordHandledError(error, "Change watering");
        setProblem("Couldn't save that. Please try again.");
      }
      return false;
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  const history = {
    householdId: household?.id ?? "",
    plant,
    frequencyDays: frequencyForWatering(plant),
    memberName,
  };
  const isReady = Boolean(user && household);

  /** `newAt` null deletes the watering. */
  const change = async (watering: IWatering, newAt: number | null) =>
    isReady && save(() => changeWatering({ ...history, watering, newAt }));

  const add = async (at: number) =>
    isReady &&
    save(async () => {
      await addPastWatering(history, { at, by: user?.uid ?? "" });
      return true;
    });

  return { change, add, isSaving, problem };
}
