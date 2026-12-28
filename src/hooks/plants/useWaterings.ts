import {
  FirebaseFirestoreTypes,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "@react-native-firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";

import { IUserPlant, IWatering } from "@/constants/IPlant";
import { useHousehold } from "@/context/household/HouseholdProvider";
import { wateringsCol } from "@/helpers/firebase/householdPaths";
import {
  parseWatering,
  withLatestWatering,
} from "@/helpers/plants/wateringHistory";
import { recordHandledError } from "@/services/CrashReporting";

export type WateringsStatus = "loading" | "error" | "ready";

/** How long the server may take before the history counts as not loaded. */
export const HISTORY_WAIT_MS = 5000;

interface Loaded {
  source: string;
  waterings: IWatering[];
  hasMore: boolean;
  status: WateringsStatus;
}

const nothingYet = (source: string): Loaded => ({
  source,
  waterings: [],
  hasMore: false,
  status: "loading",
});

/** A plant's latest waterings, newest first, kept up to date while in use. */
export function useWaterings(plant: IUserPlant, count: number) {
  const { household } = useHousehold();
  const householdId = household?.id;
  const plantId = plant.id;
  const source = `${householdId}/${plantId}`;
  const [state, setState] = useState<Loaded>(() => nothingYet(source));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!householdId) return;
    // Keeps what is on screen when only the count changes or a read fails.
    const update = (change: Partial<Loaded>) =>
      setState((current) => ({
        ...(current.source === source ? current : nothingYet(source)),
        ...change,
      }));

    // Offline, Firestore answers from this phone, which may have only some of
    // the history or none. The same happens for a moment online, so wait.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waitForServer = () => {
      timer ??= setTimeout(() => update({ status: "error" }), HISTORY_WAIT_MS);
    };
    const stopWaiting = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
    };

    waitForServer();
    const unsubscribe = onSnapshot(
      // One more than asked for, to know whether there are others.
      query(
        wateringsCol(getFirestore(), householdId, plantId),
        orderBy("at", "desc"),
        limit(count + 1)
      ),
      { includeMetadataChanges: true },
      (snapshot) => {
        const { docs, metadata } = snapshot;
        const waterings = docs
          .map((entry: FirebaseFirestoreTypes.QueryDocumentSnapshot) =>
            parseWatering(entry.id, entry.data())
          )
          .filter((entry: IWatering | null) => entry !== null);
        const loaded = {
          waterings: waterings.slice(0, count),
          hasMore: docs.length > count,
        };
        if (metadata.fromCache) {
          update(loaded);
          waitForServer();
        } else {
          stopWaiting();
          update({ ...loaded, status: "ready" });
        }
      },
      (error) => {
        stopWaiting();
        recordHandledError(error, "Watering history");
        update({ status: "error" });
      }
    );
    return () => {
      unsubscribe();
      stopWaiting();
    };
  }, [householdId, plantId, source, count, attempt]);

  const retry = useCallback(() => {
    setState((current) => ({ ...current, status: "loading" }));
    setAttempt((current) => current + 1);
  }, []);

  const { waterings, hasMore, status } =
    state.source === source ? state : nothingYet(source);
  const withLatest = useMemo(
    () => withLatestWatering(plant, waterings, hasMore),
    [plant, waterings, hasMore]
  );

  return {
    waterings: withLatest.slice(0, count),
    hasMore: hasMore || withLatest.length > count,
    status,
    retry,
  };
}
