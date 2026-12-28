const { createFakeFirestore } = require("./fakeFirestore");
const { filePreviousWatering } = require("./waterings");

const PLANT = "Households/h1/Plants/p1";
const before = { last_watered_date: 100, last_watered_by: "sam" };
const after = { last_watered_date: 200, last_watered_by: "kian" };

let db;
let store;
const file = (change = {}) =>
  filePreviousWatering({ db, ref: db.doc(PLANT), before, after, ...change });
const entry = (at) => store.get(`${PLANT}/Waterings/${at}`);

beforeEach(() => {
  ({ db, store } = createFakeFirestore());
  store.set("Users/sam", {});
});

describe("Given a plant whose last watering has no entry", () => {
  describe("When it is watered again", () => {
    it("Then the earlier watering is filed, once", async () => {
      expect(await file()).toBe(true);
      expect(await file()).toBe(false);
      expect(entry(100)).toEqual({ at: 100, by: "sam" });
    });

    it("Then someone whose account is gone isn't named", async () => {
      store.delete("Users/sam");
      await file();
      expect(entry(100)).toEqual({ at: 100, by: null });
    });

    it("Then a date given when the plant was added has no name", async () => {
      await file({ before: { last_watered_date: 100 } });
      expect(entry(100)).toEqual({ at: 100, by: null });
    });
  });

  describe("When its history is corrected to a later time", () => {
    it("Then the old time isn't filed again", async () => {
      await file({ after: { ...after, watering_corrected_at: 300 } });
      expect(entry(100)).toBeUndefined();
    });
  });

  describe("When the watering is undone, or the plant was never watered", () => {
    it("Then nothing is filed", async () => {
      await file({ before: after, after: before });
      await file({ before: {} });
      expect(store.size).toBe(1);
    });
  });
});

describe("Given the entry appears while it is being filed", () => {
  it("Then that counts as done", async () => {
    const taken = {
      get: async () => ({ exists: false }),
      create: async () => {
        throw Object.assign(new Error("exists"), { code: 6 });
      },
    };
    const ref = { collection: () => ({ doc: () => taken }) };
    expect(await file({ ref })).toBe(false);
  });
});
