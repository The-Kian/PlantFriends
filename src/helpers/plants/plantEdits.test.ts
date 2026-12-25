import { mockPlant, mockUserPlant } from "@/test-utils/MockPlant";

import { plantChanges } from "./plantEdits";

const DAY = 86_400_000;
const at = (day: number) => new Date(2026, 5, day, 12).getTime();

describe("plantChanges", () => {
  const plant = {
    ...mockUserPlant,
    custom_watering_schedule: 7,
    last_watered_date: at(1),
    next_watering_date: at(8),
  };

  it("is empty when nothing was changed", () => {
    expect(plantChanges(plant, { ...plant }, plant, mockPlant)).toEqual({});
  });

  it("holds only the edited fields, and never the watering", () => {
    const edited = {
      ...plant,
      custom_name: "Monty",
      reminders_enabled: false,
      last_watered_date: at(5),
    };
    expect(plantChanges(plant, edited, plant, mockPlant)).toEqual({
      custom_name: "Monty",
      reminders_enabled: false,
    });
  });

  it("moves the due date with the schedule", () => {
    const edited = { ...plant, custom_watering_schedule: 14 };
    expect(plantChanges(plant, edited, plant, mockPlant)).toEqual({
      custom_watering_schedule: 14,
      next_watering_date: at(15),
    });
  });

  it("counts from a watering a housemate logged while the form was open", () => {
    const edited = { ...plant, custom_watering_schedule: 3 };
    const current = { ...plant, last_watered_date: at(6) };
    expect(
      plantChanges(plant, edited, current, mockPlant).next_watering_date
    ).toBe(at(9));
  });

  it("clears the due date when the plant becomes as needed", () => {
    const edited = { ...plant, custom_watering_schedule: 0 };
    expect(plantChanges(plant, edited, plant, mockPlant)).toEqual({
      custom_watering_schedule: 0,
      next_watering_date: null,
    });
  });

  it("falls back to the species when the schedule is cleared", () => {
    const edited = { ...plant, custom_watering_schedule: null };
    const species = { ...mockPlant, watering_frequency: 10 };
    expect(plantChanges(plant, edited, plant, species).next_watering_date).toBe(
      at(11)
    );
  });

  it("plans a first check for a plant that was never watered", () => {
    const unwatered = {
      ...mockUserPlant,
      last_watered_date: null,
      next_watering_date: null,
    };
    const edited = { ...unwatered, custom_watering_schedule: 3 };
    const next = plantChanges(unwatered, edited, unwatered, mockPlant)
      .next_watering_date as number;
    expect(Math.round((next - Date.now()) / DAY)).toBe(1);
  });
});
