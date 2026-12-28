import {
  FirebaseFirestoreTypes,
  getFirestore,
  runTransaction,
  writeBatch,
} from "@react-native-firebase/firestore";

import { IUserPlant, IWatering, WateringFields } from "@/constants/IPlant";
import { plantDoc, wateringDoc } from "@/helpers/firebase/householdPaths";
import { QUEUED_WRITE_GRACE_MS } from "@/helpers/firebase/queuedWrite";

/** One plant's part of a watering or snooze, with what's needed to undo it. */
export interface PlantWrite {
  plantId: string;
  plantName: string;
  written: Partial<WateringFields>;
  previous: WateringFields;
  /** The history entry that goes with a watering. */
  watering?: IWatering;
}

export interface WriteHooks {
  /** The server hasn't confirmed the write after a few seconds. */
  onWaiting?: () => void;
  /** The server has answered. `failed` is empty when everything was saved. */
  onSettled?: (failed: PlantWrite[], error?: unknown) => void;
}

/** A plant's current values. Firestore refuses `undefined`, so gaps are null. */
export function previousFields(plant: IUserPlant): WateringFields {
  return {
    last_watered_date: plant.last_watered_date ?? null,
    next_watering_date: plant.next_watering_date ?? null,
    last_watered_by: plant.last_watered_by ?? null,
    last_watered_by_name: plant.last_watered_by_name ?? null,
    snoozed_until: plant.snoozed_until ?? null,
    snoozed_by: plant.snoozed_by ?? null,
  };
}

// The plant was deleted, or stopped being shared, before the write arrived.
const REFUSED_CODES = ["firestore/not-found", "firestore/permission-denied"];

function isRefused(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    REFUSED_CODES.includes(error.code)
  );
}

function addToBatch(
  batch: FirebaseFirestoreTypes.WriteBatch,
  householdId: string,
  { plantId, written, watering }: PlantWrite
) {
  const db = getFirestore();
  batch.update(plantDoc(db, householdId, plantId), written);
  if (watering) {
    const { id, at, by } = watering;
    batch.set(wateringDoc(db, householdId, plantId, id), { at, by });
  }
}

function saveTogether(
  householdId: string,
  writes: PlantWrite[]
): Promise<void> {
  const batch = writeBatch(getFirestore());
  writes.forEach((write) => addToBatch(batch, householdId, write));
  return batch.commit();
}

/**
 * Saves a watering or snooze of one or more plants, all in one batch so the
 * server can tell they belong together. It isn't awaited: Firestore applies the
 * batch on this phone at once and queues it while offline, so the screen can
 * move on. If the server refuses it, the plants listener puts the plants back.
 *
 * A batch fails as a whole, so when one plant can't be written the others are
 * tried again on their own. The returned function stops that, and the hooks,
 * once the action is being undone.
 */
export function commitPlantWrites(
  householdId: string,
  writes: PlantWrite[],
  { onWaiting, onSettled }: WriteHooks = {}
): () => void {
  let cancelled = false;

  const save = async (): Promise<PlantWrite[]> => {
    try {
      await saveTogether(householdId, writes);
      return [];
    } catch (error) {
      if (cancelled || writes.length === 1 || !isRefused(error)) throw error;
      const results = await Promise.allSettled(
        writes.map((write) => saveTogether(householdId, [write]))
      );
      return writes.filter((_, i) => results[i].status === "rejected");
    }
  };

  const timer = setTimeout(() => onWaiting?.(), QUEUED_WRITE_GRACE_MS);
  save().then(
    (failed) => {
      clearTimeout(timer);
      if (!cancelled) onSettled?.(failed);
    },
    (error: unknown) => {
      clearTimeout(timer);
      if (!cancelled) onSettled?.(writes, error);
    }
  );

  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}

const COMPARED_FIELDS = [
  "last_watered_date",
  "next_watering_date",
  "snoozed_until",
] as const satisfies readonly (keyof WateringFields)[];

function holds(plant: IUserPlant, values: Partial<WateringFields>): boolean {
  return COMPARED_FIELDS.every(
    (field) => (plant[field] ?? null) === (values[field] ?? null)
  );
}

/**
 * Restores plants that still hold what was written, and returns the others.
 * The history entry goes too, unless the plant still shows that watering.
 */
function restoreUnchanged(
  householdId: string,
  writes: PlantWrite[]
): Promise<PlantWrite[]> {
  const db = getFirestore();
  return runTransaction(db, async (transaction) => {
    const snapshots = await Promise.all(
      writes.map(({ plantId }) =>
        transaction.get(plantDoc(db, householdId, plantId))
      )
    );
    const entries = await Promise.all(
      writes.map(({ plantId, watering }) =>
        watering
          ? transaction.get(wateringDoc(db, householdId, plantId, watering.id))
          : null
      )
    );
    return writes.filter(({ plantId, previous, written }, i) => {
      // The rules refuse to delete an entry that isn't there.
      const deleteEntry = () => {
        const entry = entries[i];
        if (entry?.data()) transaction.delete(entry.ref);
      };
      const plant = snapshots[i].data() as IUserPlant | undefined;
      if (!plant) return true;
      // The write never reached the server, so there is nothing to restore.
      if (holds(plant, previous)) return false;
      if (!holds(plant, { ...previous, ...written })) {
        if (plant.last_watered_date !== written.last_watered_date) {
          deleteEntry();
        }
        return true;
      }
      transaction.update(plantDoc(db, householdId, plantId), previous);
      deleteEntry();
      return false;
    });
  });
}

/** As above, but a plant the server refuses doesn't hold up the others. */
async function restoreOnline(
  householdId: string,
  writes: PlantWrite[]
): Promise<PlantWrite[]> {
  try {
    return await restoreUnchanged(householdId, writes);
  } catch (error) {
    if (!isRefused(error)) throw error;
    if (writes.length === 1) return writes;
    const results = await Promise.all(
      writes.map((write) => restoreOnline(householdId, [write]))
    );
    return results.flat();
  }
}

/**
 * Puts plants back as they were before `writes`. A plant that someone has
 * watered, snoozed, rescheduled or deleted since is left alone and returned in
 * `skipped`.
 *
 * That check needs the server, so a write still waiting to sync is undone by
 * queueing the old values behind it. Offline, this only settles once the phone
 * is back online.
 */
export async function undoPlantWrites(
  householdId: string,
  writes: PlantWrite[],
  synced: boolean
): Promise<{ skipped: PlantWrite[] }> {
  if (!synced) {
    const db = getFirestore();
    const batch = writeBatch(db);
    writes.forEach(({ plantId, previous, watering }) => {
      batch.update(plantDoc(db, householdId, plantId), previous);
      if (watering) {
        batch.delete(wateringDoc(db, householdId, plantId, watering.id));
      }
    });
    try {
      await batch.commit();
      return { skipped: [] };
    } catch (error) {
      if (!isRefused(error)) throw error;
    }
  }
  return { skipped: await restoreOnline(householdId, writes) };
}
