/**
 * Shared-care notifications.
 *
 * onPlantWritten — when someone waters a plant, tells its other carers it's
 * done ("Kian watered your Monstera"), so nobody waters it twice. Plants
 * watered together ("Water all") make one message. It also plans the plant's
 * next watering reminder (./reminders.js), and keeps the watering history
 * complete (./waterings.js).
 *
 * See docs/household-sharing-plan.md.
 */
const functions = require("firebase-functions/v1");
const admin = require("./admin");

const { MAX_INSTANCES } = require("./guards");
const { logFor } = require("./log");
const { basePlantName, householdTimeZone } = require("./lookups");
const { inQuietHours, isSameDay } = require("./notifyAt");
const { sendToUsers } = require("./push");
const { planReminder } = require("./reminders");
const {
  groupedWateredMessages,
  isWatering,
  plantName,
} = require("./plantMessages");
const { filePreviousWatering, wateringsOf } = require("./waterings");

/**
 * The plants watered together with this one, itself included. "Water all"
 * writes them in one batch with one timestamp, so they share the time and the
 * person. Sorted by ID.
 */
async function wateringGroup(db, householdId, after) {
  const snap = await db
    .collection(`Households/${householdId}/Plants`)
    .where("last_watered_date", "==", after.last_watered_date)
    .get();
  return snap.docs
    .map((doc) => ({ id: doc.id, plant: doc.data() }))
    .filter(({ plant }) => plant.last_watered_by === after.last_watered_by)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * Sends the "already watered" pushes for one write to a household plant.
 * This runs once for each plant in a group, so only the run for the first
 * plant sends anything. If the group changes between runs (an undo, say) a
 * message can be missed or sent twice; that's rare and harmless.
 * Returns how many phones were notified.
 */
async function notifyWatering({
  db,
  before,
  after,
  householdId,
  plantId,
  now,
  send = sendToUsers,
}) {
  if (!isWatering(before, after)) return 0;

  const timeZone = await householdTimeZone(db, householdId);
  // Quiet hours (21:00 to 08:00 in the household's time zone) apply here too.
  // These pushes are dropped, not held until 08:00: "Sam watered the Monstera"
  // would be hours old by then and no use to anyone, and the plant's next
  // reminder is already planned from the new due date.
  if (inQuietHours(now, timeZone)) return 0;
  // A watering added for an earlier day is history, not news, and "No need to
  // water it" may no longer be true.
  if (!isSameDay(after.last_watered_date, now, timeZone)) return 0;

  const group = await wateringGroup(db, householdId, after);
  if (group.length === 0 || group[0].id !== plantId) return 0;

  const items = await Promise.all(
    group.map(async ({ id, plant }) => ({
      id,
      plant,
      name: plantName(plant, await basePlantName(db, plant)),
    }))
  );
  const messages = groupedWateredMessages({
    items,
    householdId,
    now,
    timeZone,
  });

  let sent = 0;
  for (const { uids, message } of messages) {
    sent += await send(db, uids, message, "housemateActivity");
  }
  return sent;
}

const onPlantWritten = functions
  .runWith({ maxInstances: MAX_INSTANCES })
  .firestore.document("Households/{householdId}/Plants/{plantId}")
  .onWrite(async (change, context) => {
    const { householdId, plantId } = context.params;
    const db = admin.db();
    const before = change.before.exists ? change.before.data() : null;
    const after = change.after.exists ? change.after.data() : null;
    const now = Date.now();

    const log = logFor("onPlantWritten");
    let sent;
    let plan;
    try {
      [sent, plan] = await Promise.all([
        notifyWatering({ db, before, after, householdId, plantId, now }),
        planReminder({
          db,
          ref: change.after.ref,
          householdId,
          before,
          after,
          now,
        }),
        filePreviousWatering({ db, ref: change.after.ref, before, after }),
        // Deleting a document leaves its subcollections behind.
        before && !after
          ? db.recursiveDelete(wateringsOf(change.before.ref))
          : null,
      ]);
    } catch (error) {
      log.error("onPlantWritten failed", {
        householdId,
        plantId,
        message: error && error.message,
      });
      throw error;
    }
    if (sent > 0) {
      log.info("Sent watered notifications", {
        householdId,
        plantId,
        devices: sent,
      });
    }
    if (plan) {
      log.info("Planned reminder", {
        householdId,
        plantId,
        ...plan,
      });
    }
  });

module.exports = { onPlantWritten, notifyWatering };
