import { IUserPlant } from "@/constants/IPlant";
import {
  frequencyForWatering,
  plantsToWaterNow,
} from "@/helpers/plants/waterable";
import { mockUserPlant } from "@/test-utils/MockPlant";

const NOW = new Date(2026, 9, 5, 9).getTime();
const DAY = 24 * 60 * 60 * 1000;

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterAll(() => {
  jest.useRealTimers();
});

const plant = (id: string, fields: Partial<IUserPlant>): IUserPlant => ({
  ...mockUserPlant,
  id,
  last_watered_date: NOW - 7 * DAY,
  ...fields,
});

describe("Given a household's plants", () => {
  describe("When working out what Water all covers", () => {
    it.each([
      ["overdue", { next_watering_date: NOW - 2 * DAY }, true],
      ["due later today", { next_watering_date: NOW + 60_000 }, true],
      [
        "never watered, with no due date",
        { last_watered_date: null, next_watering_date: null },
        true,
      ],
      [
        "snoozed until later today",
        { next_watering_date: NOW + 60_000, snoozed_until: NOW + 60_000 },
        false,
      ],
      ["due tomorrow", { next_watering_date: NOW + DAY }, false],
      [
        "as needed",
        { custom_watering_schedule: 0, next_watering_date: null },
        false,
      ],
      [
        "a housemate's own",
        { next_watering_date: NOW - DAY, addedBy: "user2" },
        false,
      ],
      [
        "a housemate's, but shared",
        { next_watering_date: NOW - DAY, addedBy: "user2", shared: true },
        true,
      ],
    ])("Then a plant that is %s is covered: %3$s", (_, fields, covered) => {
      const result = plantsToWaterNow([plant("a", fields)], "user1");

      expect(result).toHaveLength(covered ? 1 : 0);
    });
  });
});

describe("Given a plant to water", () => {
  const every21Days = {
    last_watered_date: NOW - 21 * DAY,
    next_watering_date: NOW,
  };

  it("Then its own schedule comes first", () => {
    expect(
      frequencyForWatering(
        plant("a", { ...every21Days, custom_watering_schedule: 10 })
      )
    ).toBe(10);
  });

  it("Then the species comes next", () => {
    expect(
      frequencyForWatering(plant("a", every21Days), {
        id: "1",
        name: "Fern",
        watering_frequency: 4,
      })
    ).toBe(4);
  });

  describe("When the species hasn't loaded", () => {
    it("Then its last interval is used, not the weekly default", () => {
      expect(frequencyForWatering(plant("a", every21Days))).toBe(21);
    });

    it("Then an interval that a snooze stretched isn't used", () => {
      expect(
        frequencyForWatering(plant("a", { ...every21Days, snoozed_until: NOW }))
      ).toBe(7);
    });
  });
});
