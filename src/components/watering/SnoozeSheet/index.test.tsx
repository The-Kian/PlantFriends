import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import React from "react";

import { Platform } from "react-native";

import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from "@testing-library/react-native";

import { quickSnooze } from "@/helpers/plants/snooze";

import SnoozeSheet from "./index";

type AndroidParams = Parameters<typeof DateTimePickerAndroid.open>[0];

const daysFromNow = (days: number, hour: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
};

describe("Given the snooze sheet", () => {
  const onPick = jest.fn();
  const onClose = jest.fn();
  const renderSheet = () =>
    render(<SnoozeSheet plantName="Fern" onPick={onPick} onClose={onClose} />);
  const startPicking = () =>
    userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Pick a day and time" }));

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("When a quick choice is pressed", () => {
    it("Then it snoozes straight away", async () => {
      renderSheet();

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "In 2 days" }));

      expect(onPick).toHaveBeenCalledWith(quickSnooze(2));
    });
  });

  describe("When a day and time are picked on iOS", () => {
    const pick = (date: Date) =>
      fireEvent(
        screen.getByTestId("snooze-picker"),
        "onChange",
        { type: "set", nativeEvent: { timestamp: date.getTime() } },
        date
      );

    it("Then the button says when, and snoozes until then", async () => {
      renderSheet();
      await startPicking();
      const date = daysFromNow(1, 18);

      pick(date);
      await userEvent
        .setup()
        .press(
          screen.getByRole("button", { name: "Snooze until tomorrow 18:00" })
        );

      expect(onPick).toHaveBeenCalledWith(date.getTime());
    });

    it("Then a time at night comes with a note", async () => {
      renderSheet();
      await startPicking();

      pick(daysFromNow(1, 22));

      expect(
        screen.getByText(/this one will arrive at 08:00/)
      ).toBeOnTheScreen();
    });

    it("Then a time in the past can't be used", async () => {
      renderSheet();
      await startPicking();

      pick(daysFromNow(-1, 9));

      expect(
        screen.getByText("That time has passed. Pick a later one.")
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: /^Snooze until/ })
      ).toBeDisabled();
    });
  });

  describe("When a day and time are picked on Android", () => {
    it("Then it asks for the day, then the time", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const open = jest
        .spyOn(DateTimePickerAndroid, "open")
        .mockImplementation(() => {});
      const answer = (call: number, date: Date) => {
        const params: AndroidParams = open.mock.calls[call][0];
        act(() =>
          params.onChange?.(
            {
              type: "set",
              nativeEvent: { timestamp: date.getTime(), utcOffset: 0 },
            },
            date
          )
        );
      };
      renderSheet();
      await startPicking();
      const date = daysFromNow(1, 18);

      expect(open.mock.calls[0][0].mode).toBe("date");
      answer(0, daysFromNow(1, 9));
      expect(open.mock.calls[1][0].mode).toBe("time");
      answer(1, date);

      await userEvent
        .setup()
        .press(
          screen.getByRole("button", { name: "Snooze until tomorrow 18:00" })
        );
      expect(onPick).toHaveBeenCalledWith(date.getTime());
    });
  });
});
