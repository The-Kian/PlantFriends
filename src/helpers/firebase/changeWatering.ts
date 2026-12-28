import {
  FirebaseFirestoreTypes,
  getDocsFromServer,
  getFirestore,
  limit,
  orderBy,
  query,
  runTransaction,
} from "@react-native-firebase/firestore";

import { IUserPlant, IWatering } from "@/constants/IPlant";
import {
  plantDoc,
  wateringDoc,
  wateringsCol,
} from "@/helpers/firebase/householdPaths";
import { firstWateringDates } from "@/helpers/plants/firstWatering";
import { snoozeEnd } from "@/helpers/plants/snooze";
import { calculateNextWateringDate } from "@/helpers/plants/wateringCalculations";
import { parseWatering } from "@/helpers/plants/wateringHistory";

// Changes to the watering history after the fact. All of them need a
// connection: only the server knows a plant's real last watering.

interface PlantHistory {
  householdId: string;
  plant: IUserPlant;
  /** 0 for an as-needed plant. */
  frequencyDays: number;
  memberName: (uid: string | null) => string | null;
}

interface WateringChange extends PlantHistory {
  watering: IWatering;
  /** The new time, or null to delete the watering. */
  newAt: number | null;
}

type LastWatering = Pick<IWatering, "at" | "by">;

/** The plant's fields once `last` is its last watering. */
function fieldsAfter(
  last: LastWatering | null,
  { frequencyDays, memberName }: PlantHistory,
  now: number
) {
  let nextWatering: number | null = null;
  if (last && frequencyDays > 0) {
    nextWatering = calculateNextWateringDate(last.at, frequencyDays);
  } else if (!last) {
    nextWatering = firstWateringDates(
      null,
      frequencyDays,
      now
    ).next_watering_date;
  }
  return {
    last_watered_date: last?.at ?? null,
    next_watering_date: nextWatering,
    last_watered_by: last?.by ?? null,
    last_watered_by_name: memberName(last?.by ?? null),
    snoozed_until: null,
    snoozed_by: null,
  } satisfies Partial<IUserPlant>;
}

/**
 * Adds a watering someone forgot to log. Only the newest watering decides the
 * due date, so an older one just joins the history.
 */
export async function addPastWatering(
  history: PlantHistory,
  { at, by }: { at: number; by: string },
  now: number = Date.now()
): Promise<void> {
  const { householdId, plant } = history;
  const db = getFirestore();
  const plantRef = plantDoc(db, householdId, plant.id);

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(plantRef);
    const current = snapshot.data() as IUserPlant | undefined;
    if (!current) throw new Error("The plant has been deleted");

    transaction.set(wateringDoc(db, householdId, plant.id, String(at)), {
      at,
      by,
    });
    if (at > (current.last_watered_date ?? 0)) {
      transaction.update(plantRef, fieldsAfter({ at, by }, history, now));
    }
  });
}

/**
 * Moves a watering to another time, or deletes it, and corrects the plant if
 * that changes its last watering.
 *
 * Returns false, having changed nothing, if someone has watered the plant or
 * changed the watering since it was shown.
 */
export async function changeWatering(
  change: WateringChange,
  now: number = Date.now()
): Promise<boolean> {
  const { householdId, plant, watering, newAt } = change;
  const db = getFirestore();
  const plantRef = plantDoc(db, householdId, plant.id);
  const entryDoc = (id: string) => wateringDoc(db, householdId, plant.id, id);
  const shownLastAt = plant.last_watered_date ?? null;

  // Transactions can't run queries, so this is checked again inside it.
  const newest = await getDocsFromServer(
    query(
      wateringsCol(db, householdId, plant.id),
      orderBy("at", "desc"),
      limit(2)
    )
  );
  const other =
    newest.docs
      .map((entry: FirebaseFirestoreTypes.QueryDocumentSnapshot) =>
        parseWatering(entry.id, entry.data())
      )
      .find((entry: IWatering | null) => entry && entry.id !== watering.id) ??
    null;

  return runTransaction(db, async (transaction) => {
    const [plantSnapshot, entry, otherEntry, lastEntry] = await Promise.all([
      transaction.get(plantRef),
      transaction.get(entryDoc(watering.id)),
      other ? transaction.get(entryDoc(other.id)) : null,
      shownLastAt ? transaction.get(entryDoc(String(shownLastAt))) : null,
    ]);
    const current = plantSnapshot.data() as IUserPlant | undefined;
    if (!current || (current.last_watered_date ?? null) !== shownLastAt) {
      return false;
    }
    const isLast = shownLastAt === watering.at;
    const hasEntry = Boolean(entry.data());
    // The plant's last watering may have no entry yet (withLatestWatering).
    if (!hasEntry && !isLast) return false;
    if (otherEntry && !otherEntry.data()) return false;

    const moved = newAt == null ? null : { at: newAt, by: watering.by };
    const overtakes = !isLast && moved && moved.at > (shownLastAt ?? 0);
    // Once overtaken, a last watering without an entry would be forgotten.
    const unfiledLast =
      overtakes && shownLastAt && !lastEntry?.data() ? shownLastAt : null;
    // Only its own person may file it. Rare: it has to be from an older build.
    if (unfiledLast && current.last_watered_by !== watering.by) return false;

    if (hasEntry) transaction.delete(entryDoc(watering.id));
    if (moved) transaction.set(entryDoc(String(moved.at)), moved);
    if (unfiledLast) {
      transaction.set(entryDoc(String(unfiledLast)), {
        at: unfiledLast,
        by: watering.by,
      });
    }

    if (isLast || overtakes) {
      const last = moved && moved.at > (other?.at ?? 0) ? moved : other;
      const fields = {
        ...fieldsAfter(last, change, now),
        watering_corrected_at: now,
      };
      // Someone snoozed it after this watering, which a new time doesn't undo.
      if (isLast && last === moved && snoozeEnd(current, now) != null) {
        fields.next_watering_date = current.next_watering_date ?? null;
        transaction.update(plantRef, {
          ...fields,
          snoozed_until: current.snoozed_until ?? null,
          snoozed_by: current.snoozed_by ?? null,
        });
      } else {
        transaction.update(plantRef, fields);
      }
    }
    return true;
  });
}
