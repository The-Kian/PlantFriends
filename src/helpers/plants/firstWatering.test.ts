import { firstWateringDates } from "./firstWatering";

describe("firstWateringDates", () => {
  const now = new Date(2026, 5, 10, 12).getTime();
  const at = (day: number) => new Date(2026, 5, day, 12).getTime();

  it("counts the schedule from the last watering", () => {
    expect(firstWateringDates(3, 7, now)).toEqual({
      last_watered_date: at(7),
      next_watering_date: at(14),
    });
  });

  it("can already be overdue", () => {
    expect(firstWateringDates(7, 3, now).next_watering_date).toBe(at(6));
  });

  it("asks for a check tomorrow when the last watering isn't known", () => {
    expect(firstWateringDates(null, 14, now)).toEqual({
      last_watered_date: null,
      next_watering_date: at(11),
    });
  });

  it("sets no due date for an as-needed plant", () => {
    expect(firstWateringDates(0, 0, now)).toEqual({
      last_watered_date: now,
      next_watering_date: null,
    });
    expect(firstWateringDates(null, 0, now)).toEqual({
      last_watered_date: null,
      next_watering_date: null,
    });
  });
});
