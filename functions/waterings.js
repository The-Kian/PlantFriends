/**
 * Watering history: Households/{hid}/Plants/{pid}/Waterings/{at}, one document
 * per watering, `{ at, by }`. The ID is the time in milliseconds, the same as
 * the plant's `last_watered_date`, so the app and the server can't file one
 * watering twice.
 *
 * The app writes the entries, together with the watering itself. This file does
 * what the app can't: fill gaps, and look after entries when plants move or
 * people leave.
 */
const { isWatering } = require("./plantMessages");

const wateringsOf = (plantRef) => plantRef.collection("Waterings");

// Firestore's "document already exists" error, as the Admin SDK reports it.
const isAlreadyExists = (error) =>
  Boolean(error) && (error.code === 6 || error.code === "already-exists");

/**
 * When a plant is watered, files the watering before it if it has no entry:
 * one from before there was a history, from an older build, or given when the
 * plant was added. Someone whose account is gone isn't named again.
 * Returns whether an entry was added.
 */
async function filePreviousWatering({ db, ref, before, after }) {
  if (!isWatering(before, after) || !before.last_watered_date) return false;
  const at = before.last_watered_date;
  const entry = wateringsOf(ref).doc(String(at));
  if ((await entry.get()).exists) return false;

  const uid = before.last_watered_by || null;
  const by = uid && (await db.doc(`Users/${uid}`).get()).exists ? uid : null;
  try {
    await entry.create({ at, by });
    return true;
  } catch (error) {
    if (isAlreadyExists(error)) return false;
    throw error;
  }
}

/** Reads the history of plants that are about to move, inside a transaction. */
async function readHistories(transaction, plantsRef, plantIds) {
  const snaps = await Promise.all(
    plantIds.map((id) => transaction.get(wateringsOf(plantsRef.doc(id)))),
  );
  return snaps.flatMap((snap, i) =>
    snap.docs.map((d) => ({ plantId: plantIds[i], id: d.id, data: d.data() })),
  );
}

/** Writes what readHistories found under the plants' new home. */
async function writeHistories(db, plantsRef, entries) {
  if (entries.length === 0) return;
  const writer = db.bulkWriter();
  const writes = entries.map(({ plantId, id, data }) =>
    writer.set(wateringsOf(plantsRef.doc(plantId)).doc(id), data),
  );
  await Promise.all([...writes, writer.close()]);
}

/**
 * Takes someone who is deleting their account off every watering they logged,
 * in households they have left too. The dates stay.
 */
async function forgetWaterer(db, uid) {
  const { docs } = await db.collectionGroup("Waterings").where("by", "==", uid).get();
  const writer = db.bulkWriter();
  const writes = docs.map((d) => writer.update(d.ref, { by: null }));
  await Promise.all([...writes, writer.close()]);
  return docs.length;
}

module.exports = {
  filePreviousWatering,
  forgetWaterer,
  isAlreadyExists,
  readHistories,
  wateringsOf,
  writeHistories,
};
