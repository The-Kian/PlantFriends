import { mockPlant, mockUserPlant } from "@/test-utils/MockPlant";

import { getWateringProgress } from "./wateringProgress";

describe("getWateringProgress", () => {
  it("never makes an as-needed plant due, even with an old due date", () => {
    const progress = getWateringProgress({
      ...mockUserPlant,
      custom_watering_schedule: 0,
      last_watered_date: Date.now(),
      next_watering_date: Date.now(),
    });

    expect(progress).toMatchObject({
      frequencyInDays: 0,
      nextWateringDate: null,
      daysUntil: null,
      status: { urgency: "ok", message: "Water when the soil is dry" },
    });
  });

  it("uses the species' name when it has no watering data", () => {
    expect(
      getWateringProgress(mockUserPlant, {
        ...mockPlant,
        watering_frequency: 0,
        scientific_name: ["Echinopsis pachanoi"],
      }).frequencyInDays
    ).toBe(14);
  });
});
