/**
 * Decides who hears about a watering and what the push says. Pure functions,
 * so they can be tested without Firestore; functions/notifications.js wires
 * them up.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function plantName(plant, basePlantName) {
  return (
    (plant.custom_name && plant.custom_name.trim()) ||
    (plant.custom_attributes && plant.custom_attributes.name) ||
    basePlantName ||
    "plant"
  );
}

// "Thu" within the next week, otherwise "12 Oct".
function formatDue(epochMs, now, timeZone) {
  const withinWeek = epochMs - now < 6 * DAY_MS;
  const options = withinWeek
    ? { weekday: "short" }
    : { day: "numeric", month: "short" };
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: timeZone || "UTC", ...options }).format(
      new Date(epochMs),
    );
  } catch {
    // An unknown time zone name.
    return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(new Date(epochMs));
  }
}

/**
 * True when this write is a watering (not an edit, create or delete). An undo
 * puts an earlier date back, so the date has to move forward. Correcting the
 * history can move it forward too, and sets `watering_corrected_at` to say so.
 */
function isWatering(before, after) {
  return Boolean(
    before &&
      after &&
      (before.watering_corrected_at || null) ===
        (after.watering_corrected_at || null) &&
      after.last_watered_by &&
      after.last_watered_date &&
      after.last_watered_date > (before.last_watered_date || 0),
  );
}

/**
 * The "already watered" pushes for a watering: one message per group of
 * recipients. The person who watered it gets nothing.
 */
function wateredMessages({ plant, plantId, householdId, name, now, timeZone }) {
  const waterer = plant.last_watered_by_name || "A housemate";
  const others = (plant.carerIds || []).filter(
    (uid) => uid !== plant.last_watered_by,
  );
  if (others.length === 0) return [];

  const nextDue =
    plant.next_watering_date && plant.next_watering_date > now
      ? ` Next due ${formatDue(plant.next_watering_date, now, timeZone)}.`
      : "";
  const data = { plantId, householdId, type: "watered" };
  const body = `No need to water it.${nextDue}`;

  // On someone's own plant it's "your Monstera"; on a shared one, "the Monstera".
  // A nickname takes no article: "Sam watered Monty".
  const nickname = isNickname(plant);
  const yours = nickname ? name : `your ${name}`;
  const the = nickname ? name : `the ${name}`;
  const owner = !plant.shared ? plant.addedBy : null;
  const messages = [];
  if (owner && others.includes(owner)) {
    messages.push({
      uids: [owner],
      message: { title: `${waterer} watered ${yours} 💧`, body, data },
    });
  }
  const rest = others.filter((uid) => uid !== owner);
  if (rest.length > 0) {
    messages.push({
      uids: rest,
      message: { title: `${waterer} watered ${the} 💧`, body, data },
    });
  }
  return messages;
}

/**
 * The pushes for plants that one person watered together. Each housemate gets
 * one message: the usual one if they look after a single plant in the group,
 * otherwise a count. The count has no plantId, so tapping it just opens the app.
 *
 * @param items `{ id, plant, name }` for each plant watered.
 */
function groupedWateredMessages({ items, householdId, now, timeZone }) {
  if (items.length === 0) return [];
  const { last_watered_by: watererId, last_watered_by_name: watererName } = items[0].plant;

  // Housemates who look after the same plants share a message.
  const groups = new Map();
  const uids = new Set(items.flatMap(({ plant }) => plant.carerIds || []));
  uids.delete(watererId);
  for (const uid of uids) {
    const theirs = items.filter(({ plant }) => (plant.carerIds || []).includes(uid));
    const key = theirs.map(({ id }) => id).join("/");
    const group = groups.get(key) || { uids: [], items: theirs };
    group.uids.push(uid);
    groups.set(key, group);
  }

  return [...groups.values()].flatMap((group) => {
    if (group.items.length > 1) {
      return [
        {
          uids: group.uids,
          message: {
            title: `${watererName || "A housemate"} watered ${group.items.length} plants 💧`,
            body: "No need to water them.",
            data: { householdId, type: "watered" },
          },
        },
      ];
    }
    const [{ id, plant, name }] = group.items;
    return wateredMessages({
      plant: { ...plant, carerIds: group.uids },
      plantId: id,
      householdId,
      name,
      now,
      timeZone,
    });
  });
}

/** A name the person gave the plant ("Monty") takes no article. */
function isNickname(plant) {
  return Boolean(plant.custom_name && plant.custom_name.trim());
}

/**
 * The "time to water" push (stage "due") or the one follow-up a day later
 * (stage "nudge"). Every carer gets the same message.
 */
function reminderMessage({ plant, plantId, householdId, name, stage }) {
  const data = { plantId, householdId, type: stage };
  const nickname = isNickname(plant);
  const The = nickname ? name : `The ${name}`;
  const the = nickname ? name : `the ${name}`;
  if (stage === "nudge") {
    return {
      title: `${The} is still thirsty 🥀`,
      body: "It was due yesterday. Tap Watered once it's done.",
      data,
    };
  }
  if (plant.shared) {
    return {
      title: `${The} needs watering 💧`,
      body: "Whoever gets there first, tap Watered.",
      data,
    };
  }
  return {
    title: `Time to water ${the} 💧`,
    body: "Tap Watered once it's done.",
    data,
  };
}

module.exports = {
  DAY_MS,
  plantName,
  formatDue,
  isWatering,
  wateredMessages,
  groupedWateredMessages,
  reminderMessage,
};
