import { IUserPlant } from "@/constants/IPlant";
import { wateringWrites } from "@/helpers/firebase/logWatering";
import {
  commitPlantWrites,
  undoPlantWrites,
} from "@/helpers/firebase/plantWrites";
import { QUEUED_WRITE_GRACE_MS } from "@/helpers/firebase/queuedWrite";
import { calculateNextWateringDate } from "@/helpers/plants/wateringCalculations";
import { firestoreError, mockFirestore } from "@/test-utils/mockFirestore";
import { mockUserPlant } from "@/test-utils/MockPlant";

const NOW = new Date("2026-10-05T09:00:00Z").getTime();
const DAY = 24 * 60 * 60 * 1000;
const kian = { uid: "user1", displayName: "Kian" };

const fern: IUserPlant = {
  ...mockUserPlant,
  id: "fern",
  custom_name: "Fern",
  last_watered_date: NOW - 7 * DAY,
  next_watering_date: NOW - DAY,
  last_watered_by: "user2",
  last_watered_by_name: "Sam",
};
// Just added, so the watering fields aren't there at all.
const cactus: IUserPlant = {
  ...mockUserPlant,
  id: "cactus",
  custom_name: "Cactus",
};

const waterBoth = () =>
  wateringWrites(
    [
      { plant: fern, frequencyDays: 7 },
      { plant: cactus, frequencyDays: 0 },
    ],
    kian,
    NOW
  );

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFirestore.batchCommit.mockReset().mockResolvedValue(undefined);
});

/** What the server has: a plant, and the history entries that exist. */
const serverHolds = (
  plants: Record<string, IUserPlant | undefined>,
  entryIds: string[] = [String(NOW)]
) =>
  mockFirestore.transactionGet.mockImplementation(async (ref) => ({
    ref,
    data: () =>
      ref.id in plants
        ? plants[ref.id]
        : entryIds.includes(ref.id) || undefined,
  }));

describe("Given two plants to water", () => {
  describe("When the writes are built", () => {
    it("Then both get the same time, their own due date and who did it", () => {
      const [first, second] = waterBoth();

      expect(first.written).toEqual({
        last_watered_date: NOW,
        next_watering_date: calculateNextWateringDate(NOW, 7),
        last_watered_by: "user1",
        last_watered_by_name: "Kian",
        snoozed_until: null,
        snoozed_by: null,
      });
      expect(second.written.last_watered_date).toBe(NOW);
      expect(second.written.next_watering_date).toBeNull();
    });

    it("Then missing fields are remembered as null, which Firestore accepts", () => {
      const [, second] = waterBoth();

      expect(second.previous).toEqual({
        last_watered_date: null,
        next_watering_date: null,
        last_watered_by: null,
        last_watered_by_name: null,
        snoozed_until: null,
        snoozed_by: null,
      });
    });
  });

  describe("When they are saved", () => {
    it("Then one batch holds both, with a history entry for each", async () => {
      const onSettled = jest.fn();

      commitPlantWrites("household1", waterBoth(), { onSettled });
      await flush();

      expect(mockFirestore.batchUpdate).toHaveBeenCalledTimes(2);
      const entries = mockFirestore.batchSet.mock.calls;
      expect(entries.map(([ref]) => ref._path)).toEqual([
        expect.stringMatching(`Plants/fern/Waterings/${NOW}$`),
        expect.stringMatching(`Plants/cactus/Waterings/${NOW}$`),
      ]);
      expect(entries[0][1]).toEqual({ at: NOW, by: "user1" });
      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(1);
      expect(onSettled).toHaveBeenCalledWith([]);
    });
  });

  describe("When one of them has been deleted", () => {
    it("Then the other is still saved and the deleted one is reported", async () => {
      const onSettled = jest.fn();
      const writes = waterBoth();
      // The batch, then the first plant on its own.
      mockFirestore.batchCommit
        .mockRejectedValueOnce(firestoreError("not-found"))
        .mockRejectedValueOnce(firestoreError("not-found"));

      commitPlantWrites("household1", writes, { onSettled });
      await flush();

      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(3);
      expect(mockFirestore.batchUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "cactus" }),
        writes[1].written
      );
      expect(mockFirestore.batchSet).toHaveBeenCalledTimes(4);
      expect(onSettled).toHaveBeenCalledWith([writes[0]]);
    });
  });

  describe("When the save fails for any other reason", () => {
    it("Then nothing is retried and both are reported", async () => {
      const onSettled = jest.fn();
      const writes = waterBoth();
      const error = firestoreError("resource-exhausted");
      mockFirestore.batchCommit.mockRejectedValue(error);

      commitPlantWrites("household1", writes, { onSettled });
      await flush();

      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(1);
      expect(onSettled).toHaveBeenCalledWith(writes, error);
    });
  });

  describe("When the phone is offline", () => {
    it("Then it reports waiting, and settles once the server answers", async () => {
      jest.useFakeTimers();
      try {
        let answer: () => void = () => {};
        mockFirestore.batchCommit.mockReturnValue(
          new Promise<void>((resolve) => (answer = resolve))
        );
        const onWaiting = jest.fn();
        const onSettled = jest.fn();

        commitPlantWrites("household1", waterBoth(), { onWaiting, onSettled });
        jest.advanceTimersByTime(QUEUED_WRITE_GRACE_MS);
        expect(onWaiting).toHaveBeenCalledTimes(1);
        expect(onSettled).not.toHaveBeenCalled();

        answer();
        await flush();
        expect(onSettled).toHaveBeenCalledWith([]);
      } finally {
        jest.useRealTimers();
      }
    });
  });
});

describe("Given a watering to undo", () => {
  const [write] = waterBoth();
  const asWritten = { ...fern, ...write.written };
  const serverHas = (plant: IUserPlant | undefined) =>
    serverHolds({ fern: plant });

  describe("When nobody has touched the plant since", () => {
    it("Then the old values go back and the entry goes", async () => {
      serverHas(asWritten);

      const { skipped } = await undoPlantWrites("household1", [write], true);

      expect(mockFirestore.transactionUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ id: "fern" }),
        write.previous
      );
      expect(mockFirestore.transactionDelete).toHaveBeenCalledWith(
        expect.objectContaining({ id: String(NOW) })
      );
      expect(skipped).toEqual([]);
    });
  });

  describe("When the entry isn't there", () => {
    it("Then it isn't deleted, which the rules would refuse", async () => {
      serverHolds({ fern: asWritten }, []);

      await undoPlantWrites("household1", [write], true);

      expect(mockFirestore.transactionUpdate).toHaveBeenCalledTimes(1);
      expect(mockFirestore.transactionDelete).not.toHaveBeenCalled();
    });
  });

  describe.each([
    // The entry goes unless the plant still shows that watering.
    ["a housemate has watered it", { last_watered_date: NOW + 1 }, 1],
    ["its schedule has changed", { next_watering_date: NOW + 3 * DAY }, 0],
  ])("When %s since", (_, change, entriesDeleted) => {
    it("Then it is left alone and reported", async () => {
      serverHas({ ...asWritten, ...change });

      const { skipped } = await undoPlantWrites("household1", [write], true);

      expect(mockFirestore.transactionUpdate).not.toHaveBeenCalled();
      expect(mockFirestore.transactionDelete).toHaveBeenCalledTimes(
        entriesDeleted
      );
      expect(skipped).toEqual([write]);
    });
  });

  describe("When the plant has been deleted since", () => {
    it("Then it is reported", async () => {
      serverHas(undefined);

      const { skipped } = await undoPlantWrites("household1", [write], true);

      expect(skipped).toEqual([write]);
    });
  });

  describe("When the server refuses one plant of several", () => {
    it("Then the others still go back and that one is reported", async () => {
      const [, second] = waterBoth();
      serverHolds({
        fern: asWritten,
        cactus: { ...cactus, ...second.written },
      });
      mockFirestore.transactionUpdate.mockImplementation(({ id }) => {
        if (id === "fern") throw firestoreError("permission-denied");
      });

      const { skipped } = await undoPlantWrites(
        "household1",
        [write, second],
        true
      );

      expect(mockFirestore.transactionUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "cactus" }),
        second.previous
      );
      expect(skipped).toEqual([write]);
      mockFirestore.transactionUpdate.mockReset();
    });
  });

  describe("When neither the watering nor the undo was accepted as a whole", () => {
    it("Then nothing is watered again, and only a deleted plant is reported", async () => {
      const [first, second] = waterBoth();
      const refusal = firestoreError("not-found");
      let refuseSave: () => void = () => {};
      mockFirestore.batchCommit
        .mockReturnValueOnce(
          new Promise((_, reject) => (refuseSave = () => reject(refusal)))
        )
        .mockRejectedValueOnce(refusal);
      serverHolds({ fern: undefined, cactus }, []);
      const onSettled = jest.fn();

      const cancel = commitPlantWrites("household1", [first, second], {
        onSettled,
      });
      cancel();
      const undone = undoPlantWrites("household1", [first, second], false);
      refuseSave();

      expect(await undone).toEqual({ skipped: [first] });
      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(2);
      expect(onSettled).not.toHaveBeenCalled();
    });
  });

  describe("When the watering hasn't reached the server yet", () => {
    it("Then the old values are queued behind it, without a transaction", async () => {
      await undoPlantWrites("household1", [write], false);

      expect(mockFirestore.transactionGet).not.toHaveBeenCalled();
      expect(mockFirestore.batchUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ id: "fern" }),
        write.previous
      );
      expect(mockFirestore.batchDelete).toHaveBeenCalledWith(
        expect.objectContaining({ id: String(NOW) })
      );
      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(1);
    });
  });
});
