// deleteAccount against a small in-memory stand-in for the Admin SDK.
// Documents are stored by path, e.g. "Households/h1/Plants/p1".

const store = new Map();
const deletedUsers = [];

const ARRAY_REMOVE = Symbol("arrayRemove");
const DELETE = Symbol("delete");

function docRef(path) {
  return {
    path,
    id: path.split("/").pop(),
    get: async () => snapshot(path),
    collection: (name) => collectionRef(`${path}/${name}`),
  };
}

function snapshot(path) {
  const data = store.get(path);
  return {
    id: path.split("/").pop(),
    ref: docRef(path),
    exists: data !== undefined,
    data: () => data,
  };
}

function childDocs(path) {
  return [...store.keys()]
    .filter(
      (key) =>
        key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes("/")
    )
    .map(snapshot);
}

let autoId = 0;

function collectionRef(path) {
  return {
    doc: (id) => docRef(`${path}/${id ?? `auto${autoId++}`}`),
    get: async () => ({ docs: childDocs(path) }),
    where: (field, op, value) => ({
      get: async () => ({
        docs: childDocs(path).filter((s) =>
          Array.isArray(s.data()[field])
            ? s.data()[field].includes(value)
            : s.data()[field] === value
        ),
      }),
    }),
  };
}

function applyUpdate(path, changes) {
  const data = structuredClone(store.get(path));
  Object.entries(changes).forEach(([key, value]) => {
    const [field, sub] = key.split(".");
    if (value === DELETE) {
      delete data[field][sub];
    } else if (value && value[ARRAY_REMOVE] !== undefined) {
      data[field] = data[field].filter((x) => x !== value[ARRAY_REMOVE]);
    } else {
      data[field] = value;
    }
  });
  store.set(path, data);
}

function bulkWriter() {
  const ops = [];
  return {
    create: (ref, data) => ops.push(() => store.set(ref.path, data)),
    set: (ref, data) => ops.push(() => store.set(ref.path, data)),
    delete: (ref) => ops.push(() => store.delete(ref.path)),
    update: (ref, data) => ops.push(() => applyUpdate(ref.path, data)),
    close: async () => ops.forEach((op) => op()),
  };
}

const db = {
  collection: collectionRef,
  collectionGroup: (name) => ({
    where: (field, op, value) => ({
      get: async () => ({
        docs: [...store.keys()]
          .filter((path) => path.split("/").at(-2) === name)
          .map(snapshot)
          .filter((s) => s.data()[field] === value),
      }),
    }),
  }),
  bulkWriter,
  recursiveDelete: async (ref) => {
    [...store.keys()]
      .filter((key) => key === ref.path || key.startsWith(`${ref.path}/`))
      .forEach((key) => store.delete(key));
  },
};

// Named mock* so jest.mock's factory may use it; it's read lazily, once
// index.js loads.
const mockAdmin = {
  initializeApp: () => {},
  db: () => db,
  auth: () => ({ deleteUser: async (uid) => deletedUsers.push(uid) }),
  FieldValue: {
    serverTimestamp: () => "now",
    arrayRemove: (value) => ({ [ARRAY_REMOVE]: value }),
    delete: () => DELETE,
  },
  Timestamp: { fromMillis: (ms) => ({ ms, toMillis: () => ms }) },
};

jest.mock("./admin", () => mockAdmin);

jest.mock(
  "firebase-functions/v1",
  () => {
    class HttpsError extends Error {
      constructor(code, message) {
        super(message);
        this.code = code;
      }
    }
    const https = { onCall: (handler) => handler, HttpsError };
    const pubsub = { schedule: () => ({ onRun: (handler) => handler }) };
    return {
      https,
      pubsub,
      runWith: () => ({
        https,
        pubsub,
        firestore: { document: () => ({ onWrite: (handler) => handler }) },
      }),
      firestore: { document: () => ({ onWrite: (handler) => handler }) },
      logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
    };
  },
  { virtual: true }
);

const { deleteAccount } = require("./index");

const anonymousPlants = () =>
  [...store.keys()].filter((key) => key.startsWith("AnonymousPlants/"));

beforeEach(() => {
  store.clear();
  deletedUsers.length = 0;
});

describe("deleteAccount", () => {
  it("deletes a solo household and anonymises its plants once", async () => {
    store.set("Users/u1", { householdId: "u1", plantsMigratedAt: 1 });
    store.set("Users/u1/UserPlants/p1", { plantId: "fern" });
    store.set("Households/u1", { memberIds: ["u1"], members: { u1: {} } });
    store.set("Households/u1/Plants/p1", { plantId: "fern", addedBy: "u1" });

    await deleteAccount({}, { auth: { uid: "u1" } });

    expect(anonymousPlants()).toHaveLength(1);
    expect([...store.keys()].filter((k) => !k.startsWith("Anonymous"))).toEqual(
      []
    );
    expect(deletedUsers).toEqual(["u1"]);
  });

  it("anonymises old plants for a user who never migrated", async () => {
    store.set("Users/u1", {});
    store.set("Users/u1/UserPlants/p1", { plantId: "fern" });
    store.set("Users/u1/UserPlants/p2", { plantId: "cactus" });

    await deleteAccount({}, { auth: { uid: "u1" } });

    expect(anonymousPlants()).toHaveLength(2);
    expect(store.has("Users/u1")).toBe(false);
  });

  it("leaves a shared household and keeps every plant for the housemates", async () => {
    store.set("Users/u2", { householdId: "u1", plantsMigratedAt: 1 });
    store.set("Households/u1", {
      memberIds: ["u1", "u2"],
      members: { u1: { displayName: "Kian" }, u2: { displayName: "Sam" } },
    });
    store.set("Households/u1/Plants/mine", {
      plantId: "fern",
      addedBy: "u2",
      carerIds: ["u2"],
    });
    store.set("Households/u1/Plants/shared", {
      plantId: "cactus",
      addedBy: "u1",
      carerIds: ["u1", "u2"],
    });

    await deleteAccount({}, { auth: { uid: "u2" } });

    expect(anonymousPlants()).toHaveLength(1);
    // Their own plant stays, shared with whoever is left and no longer
    // linked to them (docs/PRIVACY_POLICY.md).
    expect(store.get("Households/u1/Plants/mine")).toMatchObject({
      plantId: "fern",
      addedBy: null,
      carerIds: ["u1"],
      shared: true,
    });
    expect(store.get("Households/u1/Plants/shared").carerIds).toEqual(["u1"]);
    expect(store.get("Households/u1")).toEqual({
      memberIds: ["u1"],
      members: { u1: { displayName: "Kian" } },
    });
    expect(store.has("Users/u2")).toBe(false);
  });

  it("takes them off the watering history, in a household they left too", async () => {
    store.set("Users/u2", { householdId: "u1", plantsMigratedAt: 1 });
    store.set("Households/u1", {
      memberIds: ["u1", "u2"],
      members: { u1: { displayName: "Kian" }, u2: { displayName: "Sam" } },
    });
    store.set("Households/u1/Plants/p1", { addedBy: "u1", carerIds: ["u1"] });
    store.set("Households/u1/Plants/p1/Waterings/10", { at: 10, by: "u2" });
    store.set("Households/u1/Plants/p1/Waterings/20", { at: 20, by: "u1" });
    store.set("Households/old/Plants/p9/Waterings/5", { at: 5, by: "u2" });

    await deleteAccount({}, { auth: { uid: "u2" } });

    expect(store.get("Households/u1/Plants/p1/Waterings/10")).toEqual({
      at: 10,
      by: null,
    });
    expect(store.get("Households/u1/Plants/p1/Waterings/20").by).toBe("u1");
    expect(store.get("Households/old/Plants/p9/Waterings/5").by).toBeNull();
  });

  it("changes nothing when the watering history can't be searched", async () => {
    store.set("Users/u1", { householdId: "u1", plantsMigratedAt: 1 });
    store.set("Households/u1", { memberIds: ["u1"], members: { u1: {} } });
    const before = [...store.keys()];
    const search = jest.spyOn(db, "collectionGroup").mockImplementation(() => {
      throw new Error("The query requires an index");
    });

    await expect(
      deleteAccount({}, { auth: { uid: "u1" } })
    ).rejects.toMatchObject({ code: "internal" });
    search.mockRestore();

    expect([...store.keys()]).toEqual(before);
  });

  it("revokes the invites they made, and only theirs", async () => {
    store.set("Users/u1", { householdId: "u1", plantsMigratedAt: 1 });
    store.set("Households/u1", { memberIds: ["u1"], members: { u1: {} } });
    store.set("Invites/AAAAAAAA", { householdId: "u1", createdBy: "u1" });
    store.set("Invites/BBBBBBBB", { householdId: "other", createdBy: "u9" });

    await deleteAccount({}, { auth: { uid: "u1" } });

    expect(store.has("Invites/AAAAAAAA")).toBe(false);
    expect(store.has("Invites/BBBBBBBB")).toBe(true);
  });

  it("keys anonymised plants by the plant's ID, so a retry doesn't duplicate them", async () => {
    const setup = () => {
      store.set("Users/u1", { householdId: "u1", plantsMigratedAt: 1 });
      store.set("Households/u1", { memberIds: ["u1"], members: { u1: {} } });
      store.set("Households/u1/Plants/p1", { plantId: "fern", addedBy: "u1" });
    };
    setup();
    await deleteAccount({}, { auth: { uid: "u1" } });
    // The same call again, as if the first had failed after anonymising.
    setup();
    await deleteAccount({}, { auth: { uid: "u1" } });

    expect(anonymousPlants()).toEqual(["AnonymousPlants/p1"]);
  });

  it("shares plants only they looked after, and hands over the household", async () => {
    store.set("Users/u1", { householdId: "u1", plantsMigratedAt: 1 });
    store.set("Households/u1", {
      createdBy: "u1",
      memberIds: ["u1", "u2"],
      members: { u1: { displayName: "Kian" }, u2: { displayName: "Sam" } },
    });
    store.set("Households/u1/Plants/sams", {
      plantId: "fern",
      addedBy: "u2",
      carerIds: ["u1"],
      shared: false,
    });

    await deleteAccount({}, { auth: { uid: "u1" } });

    expect(store.get("Households/u1/Plants/sams")).toMatchObject({
      carerIds: ["u2"],
      shared: true,
    });
    expect(store.get("Households/u1")).toEqual({
      createdBy: "u2",
      memberIds: ["u2"],
      members: { u2: { displayName: "Sam" } },
    });
  });
});
