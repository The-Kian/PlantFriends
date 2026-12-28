import React from "react";

import { Alert, AlertButton } from "react-native";

import {
  act,
  fireEvent,
  screen,
  userEvent,
} from "@testing-library/react-native";

import { AuthContext } from "@/context/auth/AuthProvider";
import {
  addPastWatering,
  changeWatering,
} from "@/helpers/firebase/changeWatering";
import mockAuthContextValue from "@/test-utils/MockAuthContextValue";
import mockUser from "@/test-utils/MockFirebaseUser";
import { firestoreError } from "@/test-utils/mockFirestore";
import { mockUserPlant } from "@/test-utils/MockPlant";
import { renderWithProviders } from "@/test-utils/renderWithProviders";

import WateringSheet from "./index";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/helpers/firebase/changeWatering");
jest.mock("@/services/CrashReporting");

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};
const at = daysAgo(2).getTime();
const watering = { id: String(at), at, by: "user1" };

const press = (name: string | RegExp) =>
  userEvent.setup().press(screen.getByRole("button", { name }));
const pick = (date: Date) =>
  fireEvent(
    screen.getByTestId("watering-picker"),
    "onChange",
    { type: "set", nativeEvent: { timestamp: date.getTime() } },
    date
  );

describe("Given the watering sheet", () => {
  const onClose = jest.fn();
  const show = (toChange?: typeof watering) =>
    renderWithProviders(
      <AuthContext.Provider value={{ ...mockAuthContextValue, user: mockUser }}>
        <WateringSheet
          plant={mockUserPlant}
          watering={toChange}
          onClose={onClose}
        />
      </AuthContext.Provider>
    );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(changeWatering).mockResolvedValue(true);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("When a watering gets another time", () => {
    const edit = async () => {
      show(watering);
      await press("Edit time");
      pick(daysAgo(3));
      await press(/^Save as/);
    };

    it("Then it is saved to the minute, and the sheet closes", async () => {
      await edit();

      const { newAt } = jest.mocked(changeWatering).mock.calls[0][0];
      const minutesOff = Math.abs((newAt ?? 0) - daysAgo(3).getTime()) / 60_000;
      expect(minutesOff).toBeLessThan(2);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        "the phone is offline",
        firestoreError("unavailable"),
        /need a connection/,
      ],
      ["the server refuses", firestoreError("permission-denied"), /try again/],
    ])("Then it stays open and says so when %s", async (_, error, message) => {
      jest.mocked(changeWatering).mockRejectedValue(error);
      await edit();

      expect(screen.getByText(message)).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("Then it says when someone else got there first", async () => {
      jest.mocked(changeWatering).mockResolvedValue(false);
      await edit();

      expect(screen.getByText(/has just changed/)).toBeOnTheScreen();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("When it is still saving", () => {
    it("Then it can't be closed, so a failure is seen", async () => {
      jest.mocked(changeWatering).mockReturnValue(new Promise(() => {}));
      show(watering);
      await press("Edit time");
      await press(/^Save as/);

      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
      // The backdrop is hidden from screen readers, so it isn't found by role.
      await userEvent.setup().press(
        screen.getByLabelText("Close watering", {
          includeHiddenElements: true,
        })
      );
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("When Delete is pressed", () => {
    it("Then it asks first", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      show(watering);

      await press("Delete");
      expect(changeWatering).not.toHaveBeenCalled();

      const buttons: AlertButton[] = alert.mock.calls[0][2] ?? [];
      await act(async () =>
        buttons.find(({ text }) => text === "Delete")?.onPress?.()
      );
      expect(changeWatering).toHaveBeenCalledWith(
        expect.objectContaining({ watering, newAt: null })
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("When a past watering is added", () => {
    it("Then it is logged for that time", async () => {
      show();
      await press("Pick a day and time");
      pick(daysAgo(1));
      await press(/^Save as/);

      expect(addPastWatering).toHaveBeenCalledWith(
        expect.objectContaining({ plant: mockUserPlant }),
        { at: expect.any(Number), by: "user1" }
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("Then a time in the future can't be saved", async () => {
      show();
      await press("Pick a day and time");
      pick(daysAgo(-1));

      expect(screen.getByText(/hasn't come yet/)).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: /^Save as/ })).toBeDisabled();
    });
  });
});
