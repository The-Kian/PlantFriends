import {
  formatWateringTime,
  parseWatering,
  withCurrentSeconds,
  withLatestWatering,
} from "@/helpers/plants/wateringHistory";
import { mockUserPlant } from "@/test-utils/MockPlant";

const entry = (at: number, by: string | null = "user1") => ({
  id: String(at),
  at,
  by,
});

describe("Given a stored entry", () => {
  it("Then it is read, and anything malformed is left out", () => {
    expect(parseWatering("5", { at: 5, by: "user1" })).toEqual(entry(5));
    expect(parseWatering("5", { at: 5 })).toEqual(entry(5, null));
    expect(parseWatering("5", { at: "5", by: "user1" })).toBeNull();
    expect(parseWatering("5", undefined)).toBeNull();
  });
});

describe("Given a plant's own last watering", () => {
  const plant = {
    ...mockUserPlant,
    last_watered_date: 20,
    last_watered_by: "user2",
  };

  it("Then it joins a history that doesn't have it, in date order", () => {
    expect(withLatestWatering(plant, [], false)).toEqual([entry(20, "user2")]);
    expect(withLatestWatering(plant, [entry(30), entry(10)], true)).toEqual([
      entry(30),
      entry(20, "user2"),
      entry(10),
    ]);
  });

  it("Then it isn't added twice, or out of place in a partial history", () => {
    const has = [entry(20), entry(10)];
    expect(withLatestWatering(plant, has, false)).toBe(has);
    const later = [entry(40), entry(30)];
    expect(withLatestWatering(plant, later, true)).toBe(later);
  });

  it("Then a plant that was never watered adds nothing", () => {
    expect(withLatestWatering(mockUserPlant, [], false)).toEqual([]);
  });
});

describe("Given a time from a picker", () => {
  it("Then it gets the current seconds, and this minute isn't the future", () => {
    const now = new Date(2026, 11, 28, 12, 30, 41, 123).getTime();
    const picked = new Date(2026, 11, 27, 9, 15).getTime();
    expect(withCurrentSeconds(picked, now)).toBe(
      new Date(2026, 11, 27, 9, 15, 41, 123).getTime()
    );
    expect(withCurrentSeconds(now, now)).toBe(now);
  });
});

describe("Given a watering to show", () => {
  const now = new Date(2026, 11, 28, 12).getTime();
  const at = (year: number) => new Date(year, 11, 26, 15, 40).getTime();

  it("Then the year shows only when it isn't this one", () => {
    expect(formatWateringTime(entry(at(2026)), now)).toBe("Sat 26 Dec, 15:40");
    expect(formatWateringTime(entry(at(2025)), now)).toBe(
      "Fri 26 Dec 2025, 15:40"
    );
  });

  it("Then the time is left out when nobody is named", () => {
    expect(formatWateringTime(entry(at(2026), null), now)).toBe("Sat 26 Dec");
  });
});
