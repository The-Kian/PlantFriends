import React from "react";

import { fireEvent, render, screen } from "@testing-library/react-native";

import { formatLastWatered, WateringPrediction } from "./WateringPrediction";

// Themed components are mocked in jest/setup.js

describe("WateringPrediction", () => {
  const fixedNow = new Date("2025-12-18T10:00:00.000Z");

  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(fixedNow);
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it("renders 'not watered' state and handles first log action", () => {
    const onLog = jest.fn();

    render(
      <WateringPrediction
        lastWatered={null}
        wateringFrequency={7}
        onLogWatering={onLog}
      />
    );

    expect(screen.getByText("This plant hasn't been watered yet")).toBeTruthy();

    const firstLogButton = screen.getByText("Log First Watering");
    fireEvent.press(firstLogButton);
    expect(onLog).toHaveBeenCalled();
  });

  it("shows soon status when within threshold", () => {
    const onLog = jest.fn();

    // last watered 5 days ago, frequency 7 days => 2 days until
    const lastWatered = new Date(fixedNow).getTime() - 5 * 24 * 60 * 60 * 1000;

    render(
      <WateringPrediction
        lastWatered={lastWatered}
        wateringFrequency={7}
        onLogWatering={onLog}
      />
    );

    expect(screen.getByText(/Water in 2 days/)).toBeTruthy();
    expect(screen.getByText("Log Watering")).toBeTruthy();
  });

  it("shows the stored due date, which the reminder uses", () => {
    const day = 24 * 60 * 60 * 1000;
    render(
      <WateringPrediction
        lastWatered={fixedNow.getTime() - day}
        wateringFrequency={7}
        nextWatering={fixedNow.getTime() + 3 * day}
        onLogWatering={jest.fn()}
      />
    );

    expect(screen.getByText("Water in 3 days")).toBeTruthy();
  });

  it("shows an as-needed plant without a due date", () => {
    render(
      <WateringPrediction
        lastWatered={fixedNow.getTime()}
        customSchedule={0}
        onLogWatering={jest.fn()}
      />
    );

    expect(screen.getByText("Water when the soil is dry")).toBeTruthy();
    expect(screen.getByText("As needed")).toBeTruthy();
    expect(screen.getByText("Not scheduled")).toBeTruthy();
  });

  it("shows overdue status for past due dates", () => {
    const onLog = jest.fn();

    // last watered 10 days ago, frequency 7 => overdue by 3 days
    const lastWatered = new Date(fixedNow).getTime() - 10 * 24 * 60 * 60 * 1000;

    render(
      <WateringPrediction
        lastWatered={lastWatered}
        wateringFrequency={7}
        onLogWatering={onLog}
      />
    );

    expect(screen.getByText(/Overdue by 3 days/)).toBeTruthy();
  });
});

describe("formatLastWatered", () => {
  const now = new Date("2026-10-05T12:00:00Z").getTime();
  const day = 24 * 60 * 60 * 1000;

  it("says who watered it when given a name", () => {
    expect(formatLastWatered(now - 2 * day, now, "Sam")).toBe(
      "Watered 2 days ago by Sam"
    );
    expect(formatLastWatered(now, now, "Sam")).toBe("Watered today by Sam");
  });

  it("leaves the name off otherwise", () => {
    expect(formatLastWatered(now - day, now)).toBe("Watered yesterday");
    expect(formatLastWatered(null, now, "Sam")).toBe("Not watered yet");
  });
});

describe("Given a snoozed plant", () => {
  const now = new Date(2026, 9, 5, 9).getTime();
  const until = new Date(2026, 9, 6, 18).getTime();

  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  it("Then it says until when, and who snoozed it", () => {
    render(
      <WateringPrediction
        lastWatered={now - 7 * 24 * 60 * 60 * 1000}
        customSchedule={7}
        nextWatering={until}
        snoozedUntil={until}
        snoozedBy="Sam"
      />
    );

    expect(
      screen.getByText("Snoozed until tomorrow 18:00 by Sam")
    ).toBeOnTheScreen();
  });

  it("Then watering isn't offered to someone who may not", () => {
    render(<WateringPrediction lastWatered={null} />);

    expect(screen.queryByText("Log First Watering")).not.toBeOnTheScreen();
  });
});
