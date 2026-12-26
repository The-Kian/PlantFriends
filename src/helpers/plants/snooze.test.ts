import {
  formatSnoozeEnd,
  isInQuietHours,
  isValidSnooze,
  quickSnooze,
  snoozeEnd,
  snoozeMessage,
} from "@/helpers/plants/snooze";

// Monday 5 October 2026, 09:30 on this phone.
const NOW = new Date(2026, 9, 5, 9, 30).getTime();
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute).getTime();

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterAll(() => {
  jest.useRealTimers();
});

describe("Given a plant that was snoozed", () => {
  const until = at(8, 18);
  const plant = { snoozed_until: until, next_watering_date: until };

  it("Then it is snoozed until that time", () => {
    expect(snoozeEnd(plant)).toBe(until);
  });

  it("Then the snooze ends when the time comes", () => {
    expect(snoozeEnd(plant, until)).toBeNull();
  });

  it("Then it ends if the due date moves, even in an older build", () => {
    expect(snoozeEnd({ ...plant, next_watering_date: at(12, 9) })).toBeNull();
  });

  it("Then a housemate's name is added when given", () => {
    expect(snoozeMessage(until)).toBe("Snoozed until Thu 18:00");
    expect(snoozeMessage(until, "Sam")).toBe("Snoozed until Thu 18:00 by Sam");
  });
});

describe("Given a time to snooze until", () => {
  it.each([
    ["later today", at(5, 18), "today 18:00"],
    ["tomorrow", at(6, 9), "tomorrow 09:00"],
    ["this week", at(10, 18), "Sat 18:00"],
    ["a week or more away", at(17, 18), "Sat 17 Oct 18:00"],
  ])("Then %s reads well", (_, until, text) => {
    expect(formatSnoozeEnd(until)).toBe(text);
  });

  it("Then quick choices are at 09:00", () => {
    expect(quickSnooze(2)).toBe(at(7, 9));
  });

  it("Then it must be in the next 14 days", () => {
    expect(isValidSnooze(NOW)).toBe(false);
    expect(isValidSnooze(NOW + 1)).toBe(true);
    expect(isValidSnooze(at(19, 23))).toBe(true);
    expect(isValidSnooze(at(20, 0))).toBe(false);
  });

  it("Then 21:00 to 07:59 counts as quiet hours", () => {
    expect(isInQuietHours(at(6, 20, 59))).toBe(false);
    expect(isInQuietHours(at(6, 21))).toBe(true);
    expect(isInQuietHours(at(6, 7, 59))).toBe(true);
    expect(isInQuietHours(at(6, 8))).toBe(false);
  });
});
