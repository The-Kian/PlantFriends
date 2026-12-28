jest.mock("./admin", () => ({ db: jest.fn() }));
jest.mock(
  "firebase-functions/v1",
  () => {
    const firestore = { document: () => ({ onWrite: (handler) => handler }) };
    const pubsub = { schedule: () => ({ onRun: (handler) => handler }) };
    return {
      firestore,
      pubsub,
      runWith: () => ({ firestore, pubsub }),
      logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    };
  },
  { virtual: true } // CI doesn't install functions/ dependencies
);

const { createFakeFirestore } = require("./fakeFirestore");
const admin = require("./admin");
const { notifyWatering, onPlantWritten } = require("./notifications");

const NOW = Date.parse("2026-10-05T10:00:00Z");

// The household, the species and the household's plants, as notifyWatering
// finds them once the watering has been written.
function dbWith(plants) {
  const { db, store } = createFakeFirestore();
  store.set("Households/h1", { timeZone: "Europe/London" });
  store.set("Plants/monstera", { name: "Monstera" });
  Object.entries(plants).forEach(([id, plant]) =>
    store.set(`Households/h1/Plants/${id}`, plant)
  );
  return db;
}

const before = {
  plantId: "monstera",
  addedBy: "sam",
  carerIds: ["sam"],
  last_watered_date: 1,
};
const watered = {
  ...before,
  last_watered_date: NOW,
  last_watered_by: "kian",
  last_watered_by_name: "Kian",
};

const db = dbWith({ p1: watered });

describe("notifyWatering", () => {
  it("tells the plant's owner, using the species name and their notification setting", async () => {
    const send = jest.fn(async () => 1);

    const sent = await notifyWatering({
      db,
      before,
      after: watered,
      householdId: "h1",
      plantId: "p1",
      now: NOW,
      send,
    });

    expect(sent).toBe(1);
    expect(send).toHaveBeenCalledWith(
      db,
      ["sam"],
      expect.objectContaining({
        title: "Kian watered your Monstera 💧",
        data: { plantId: "p1", householdId: "h1", type: "watered" },
      }),
      "housemateActivity"
    );
  });

  it("drops the push during quiet hours instead of holding it", async () => {
    const send = jest.fn(async () => 1);
    const args = { db, before, after: watered, householdId: "h1", plantId: "p1", send };

    // 22:30 and 07:30 in London (BST in October is UTC+1).
    for (const night of ["2026-10-05T21:30:00Z", "2026-10-05T06:30:00Z"]) {
      expect(await notifyWatering({ ...args, now: Date.parse(night) })).toBe(0);
    }
    expect(send).not.toHaveBeenCalled();

    // 08:00 local is sent again.
    expect(
      await notifyWatering({ ...args, now: Date.parse("2026-10-05T07:00:00Z") })
    ).toBe(1);
  });

  it("sends nothing for an edit, a new plant or a deleted one", async () => {
    const send = jest.fn();
    const args = { db, householdId: "h1", plantId: "p1", now: NOW, send };

    await notifyWatering({
      ...args,
      before: watered,
      after: { ...watered, custom_name: "Monty" },
    });
    await notifyWatering({ ...args, before: null, after: watered });
    await notifyWatering({ ...args, before: watered, after: null });

    expect(send).not.toHaveBeenCalled();
  });

  it("sends nothing for a watering added for an earlier day", async () => {
    const send = jest.fn(async () => 1);
    // 23:30 in London the evening before.
    const late = {
      ...watered,
      last_watered_date: Date.parse("2026-10-04T22:30:00Z"),
    };
    const args = { before, householdId: "h1", plantId: "p1", now: NOW, send };

    await notifyWatering({ ...args, db: dbWith({ p1: late }), after: late });
    expect(send).not.toHaveBeenCalled();

    const early = {
      ...watered,
      last_watered_date: Date.parse("2026-10-04T23:30:00Z"),
    };
    await notifyWatering({ ...args, db: dbWith({ p1: early }), after: early });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when a correction moves the watering later", async () => {
    const send = jest.fn();
    const corrected = {
      ...watered,
      last_watered_date: NOW + 1000,
      watering_corrected_at: NOW + 2000,
    };

    await notifyWatering({
      db: dbWith({ p1: corrected }),
      before: watered,
      after: corrected,
      householdId: "h1",
      plantId: "p1",
      now: NOW + 2000,
      send,
    });

    expect(send).not.toHaveBeenCalled();
  });

  it("sends nothing when an undo puts an earlier watering back", async () => {
    const send = jest.fn();
    const alexs = { ...watered, last_watered_date: NOW - 1000, last_watered_by: "alex" };

    await notifyWatering({
      db: dbWith({ p1: alexs }),
      before: watered,
      after: alexs,
      householdId: "h1",
      plantId: "p1",
      now: NOW,
      send,
    });

    expect(send).not.toHaveBeenCalled();
  });

  describe("when several plants are watered together", () => {
    // onPlantWritten runs once for each plant, in no particular order.
    const runForEach = async (plants, ids) => {
      const send = jest.fn(async () => 1);
      const groupDb = dbWith(plants);
      for (const plantId of ids) {
        await notifyWatering({
          db: groupDb,
          before,
          after: plants[plantId],
          householdId: "h1",
          plantId,
          now: NOW,
          send,
        });
      }
      return send;
    };

    it("sends each housemate one message with their own count", async () => {
      const plants = {
        p1: watered,
        p2: { ...watered, carerIds: ["sam", "alex", "kian"], shared: true },
        p3: { ...watered, carerIds: ["sam", "alex", "kian"], shared: true },
      };

      const send = await runForEach(plants, ["p3", "p1", "p2"]);

      expect(send.mock.calls.map(([, uids, message]) => [uids, message.title])).toEqual([
        [["sam"], "Kian watered 3 plants 💧"],
        [["alex"], "Kian watered 2 plants 💧"],
      ]);
    });

    it("keeps waterings by someone else, or at another time, apart", async () => {
      const plants = {
        p1: { ...watered, last_watered_by: "alex", last_watered_by_name: "Alex" },
        p2: watered,
        p3: { ...watered, last_watered_date: NOW - 1 },
      };

      const send = await runForEach(plants, ["p2"]);

      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][2].title).toBe("Kian watered your Monstera 💧");
    });
  });
});

describe("onPlantWritten", () => {
  const path = "Households/h1/Plants/p1";
  const change = (from, to) => ({
    before: { exists: Boolean(from), data: () => from, ref: admin.db().doc(path) },
    after: { exists: Boolean(to), data: () => to, ref: admin.db().doc(path) },
  });
  const run = (from, to) =>
    onPlantWritten(change(from, to), {
      params: { householdId: "h1", plantId: "p1" },
    });

  it("deletes a plant's history with it", async () => {
    const fake = dbWith({});
    fake.recursiveDelete = jest.fn(async () => {});
    admin.db.mockReturnValue(fake);

    await run(watered, null);

    expect(fake.recursiveDelete).toHaveBeenCalledWith(
      expect.objectContaining({ path: `${path}/Waterings` })
    );
  });

  it("files the watering before this one", async () => {
    const fake = dbWith({ p1: watered });
    admin.db.mockReturnValue(fake);

    await run(before, watered);

    const entry = await fake.doc(`${path}/Waterings/1`).get();
    expect(entry.data()).toEqual({ at: 1, by: null });
  });
});
