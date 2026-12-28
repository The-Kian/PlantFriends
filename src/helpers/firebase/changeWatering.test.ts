import { getDocsFromServer } from "@react-native-firebase/firestore";

import { IUserPlant } from "@/constants/IPlant";
import {
  addPastWatering,
  changeWatering,
} from "@/helpers/firebase/changeWatering";
import { calculateNextWateringDate } from "@/helpers/plants/wateringCalculations";
import { mockFirestore } from "@/test-utils/mockFirestore";
import { mockUserPlant } from "@/test-utils/MockPlant";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-28T12:00:00Z").getTime();
const day = (daysAgo: number) => NOW - daysAgo * DAY;
const entry = (at: number, by: string | null = "user1") => ({
  id: String(at),
  at,
  by,
});
const memberName = (uid: string | null) =>
  uid && ({ user1: "Kian", user2: "Sam" }[uid] ?? null);

const plantWateredAt = (at: number | null): IUserPlant => ({
  ...mockUserPlant,
  id: "fern",
  last_watered_date: at,
  last_watered_by: "user1",
});

/** What the server has: the plant's last watering and the history. */
const serverHas = (
  lastWatered: number | null,
  entries: ReturnType<typeof entry>[],
  change: Partial<IUserPlant> = {}
) => {
  const stored = (id: string) => entries.find((e) => e.id === id);
  jest.mocked(getDocsFromServer as jest.Mock).mockResolvedValue({
    docs: [...entries]
      .sort((a, b) => b.at - a.at)
      .slice(0, 2)
      .map((e) => ({ id: e.id, data: () => e })),
  });
  mockFirestore.transactionGet.mockImplementation(async (ref) => ({
    ref,
    data: () =>
      ref.id === "fern"
        ? { ...plantWateredAt(lastWatered), ...change }
        : stored(ref.id),
  }));
};

const change = (
  watering: ReturnType<typeof entry>,
  newAt: number | null,
  shownLast: number | null
) =>
  changeWatering(
    {
      householdId: "household1",
      plant: plantWateredAt(shownLast),
      watering,
      newAt,
      frequencyDays: 7,
      memberName,
    },
    NOW
  );

const plantChange = () => mockFirestore.transactionUpdate.mock.lastCall?.[1];

describe("Given a plant's watering history", () => {
  beforeEach(() => jest.clearAllMocks());

  describe("When the latest watering is deleted", () => {
    it("Then the one before it counts, with its person and due date", async () => {
      serverHas(day(1), [entry(day(1)), entry(day(5), "user2")]);

      expect(await change(entry(day(1)), null, day(1))).toBe(true);

      expect(mockFirestore.transactionDelete).toHaveBeenCalledWith(
        expect.objectContaining({ id: String(day(1)) })
      );
      expect(plantChange()).toEqual({
        last_watered_date: day(5),
        next_watering_date: calculateNextWateringDate(day(5), 7),
        last_watered_by: "user2",
        last_watered_by_name: "Sam",
        snoozed_until: null,
        snoozed_by: null,
        watering_corrected_at: NOW,
      });
    });

    it("Then with none left the plant is unwatered and checked tomorrow", async () => {
      serverHas(day(1), [entry(day(1))]);

      await change(entry(day(1)), null, day(1));

      expect(plantChange()).toMatchObject({
        last_watered_date: null,
        last_watered_by: null,
        next_watering_date: calculateNextWateringDate(NOW, 1),
      });
    });
  });

  describe("When the latest watering gets another time", () => {
    it("Then the plant follows it, marked as a correction", async () => {
      serverHas(day(2), [entry(day(2)), entry(day(5))]);

      await change(entry(day(2)), day(1), day(2));

      expect(mockFirestore.transactionSet).toHaveBeenCalledWith(
        expect.objectContaining({ id: String(day(1)) }),
        { at: day(1), by: "user1" }
      );
      expect(plantChange()).toMatchObject({
        last_watered_date: day(1),
        watering_corrected_at: NOW,
      });
    });

    it("Then moved behind another, the other becomes the last", async () => {
      serverHas(day(1), [entry(day(1)), entry(day(5), "user2")]);

      await change(entry(day(1)), day(8), day(1));

      expect(plantChange()).toMatchObject({
        last_watered_date: day(5),
        last_watered_by: "user2",
      });
    });
  });

  describe("When the latest watering is moved on a snoozed plant", () => {
    const until = NOW + 2 * DAY;
    const snoozed = {
      next_watering_date: until,
      snoozed_until: until,
      snoozed_by: "user2",
    };

    it("Then the snooze stays", async () => {
      serverHas(day(2), [entry(day(2))], snoozed);
      await change(entry(day(2)), day(3), day(2));
      expect(plantChange()).toMatchObject({
        ...snoozed,
        last_watered_date: day(3),
      });
    });

    it("Then deleting it ends the snooze", async () => {
      serverHas(day(2), [entry(day(2)), entry(day(4))], snoozed);
      await change(entry(day(2)), null, day(2));
      expect(plantChange()).toMatchObject({
        next_watering_date: calculateNextWateringDate(day(4), 7),
        snoozed_until: null,
      });
    });
  });

  describe("When an older one overtakes a last watering with no entry", () => {
    it("Then your own is filed, so it isn't forgotten", async () => {
      serverHas(day(3), [entry(day(5))]);

      expect(await change(entry(day(5)), day(2), day(3))).toBe(true);

      expect(mockFirestore.transactionSet).toHaveBeenCalledWith(
        expect.objectContaining({ id: String(day(3)) }),
        { at: day(3), by: "user1" }
      );
    });

    it("Then a housemate's stops the change", async () => {
      serverHas(day(3), [entry(day(5))], { last_watered_by: "user2" });

      expect(await change(entry(day(5)), day(2), day(3))).toBe(false);

      expect(mockFirestore.transactionSet).not.toHaveBeenCalled();
    });
  });

  describe("When a forgotten watering is added", () => {
    const add = (at: number) =>
      addPastWatering(
        {
          householdId: "household1",
          // What the phone shows is out of date.
          plant: plantWateredAt(day(9)),
          frequencyDays: 7,
          memberName,
        },
        { at, by: "user1" },
        NOW
      );

    it("Then the newest one moves the due date, and isn't a correction", async () => {
      serverHas(day(3), []);
      await add(day(1));

      expect(mockFirestore.transactionSet).toHaveBeenCalledWith(
        expect.objectContaining({ id: String(day(1)) }),
        { at: day(1), by: "user1" }
      );
      expect(plantChange()).toMatchObject({
        last_watered_date: day(1),
        next_watering_date: calculateNextWateringDate(day(1), 7),
        last_watered_by_name: "Kian",
      });
      expect(plantChange()).not.toHaveProperty("watering_corrected_at");
    });

    it("Then one older than the server's last leaves the plant alone", async () => {
      serverHas(day(3), []);
      await add(day(5));

      expect(mockFirestore.transactionSet).toHaveBeenCalledTimes(1);
      expect(mockFirestore.transactionUpdate).not.toHaveBeenCalled();
    });
  });

  describe("When an older watering changes", () => {
    it("Then the plant stays as it is", async () => {
      serverHas(day(1), [entry(day(1)), entry(day(5))]);

      await change(entry(day(5)), day(6), day(1));

      expect(mockFirestore.transactionSet).toHaveBeenCalledTimes(1);
      expect(mockFirestore.transactionUpdate).not.toHaveBeenCalled();
    });

    it("Then moved past the last one, it becomes the last", async () => {
      serverHas(day(3), [entry(day(3)), entry(day(5))]);

      await change(entry(day(5)), day(2), day(3));

      expect(plantChange()).toMatchObject({ last_watered_date: day(2) });
    });

    it("Then a last watering with no entry of its own still counts", async () => {
      serverHas(day(1), [entry(day(9))]);

      await change(entry(day(9)), day(8), day(1));

      expect(mockFirestore.transactionUpdate).not.toHaveBeenCalled();
    });
  });

  describe("When the latest watering has no entry yet", () => {
    it("Then it can still be deleted, without deleting what isn't there", async () => {
      serverHas(day(1), []);

      expect(await change(entry(day(1)), null, day(1))).toBe(true);

      expect(mockFirestore.transactionDelete).not.toHaveBeenCalled();
      expect(plantChange()).toMatchObject({ last_watered_date: null });
    });
  });

  describe.each([
    [
      "a housemate has watered it",
      day(0),
      [entry(day(0), "user2"), entry(day(1))],
      day(1),
    ],
    ["the entry has gone", day(0), [entry(day(0))], day(0)],
  ])("When %s meanwhile", (_, onServer, entries, shown) => {
    it("Then nothing changes and it says so", async () => {
      serverHas(onServer, entries);

      expect(await change(entry(day(1)), null, shown)).toBe(false);

      expect(mockFirestore.transactionUpdate).not.toHaveBeenCalled();
      expect(mockFirestore.transactionDelete).not.toHaveBeenCalled();
    });
  });
});
