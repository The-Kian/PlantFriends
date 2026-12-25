import React from "react";

import { AccessibilityInfo, Alert, View } from "react-native";

import { act, screen, userEvent } from "@testing-library/react-native";

import { IUserPlant } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import {
  ANY_TAP_MS,
  DOUBLE_TAP_MS,
  UNDO_MS,
  UndoProvider,
} from "@/context/undo/UndoProvider";
import { QUEUED_WRITE_GRACE_MS } from "@/helpers/firebase/queuedWrite";
import { registerWithExplanation } from "@/helpers/notifications/registerWithExplanation";
import { useWateringActions } from "@/hooks/plants/useWateringActions";
import { setupStore } from "@/store/store";
import mockAuthContextValue from "@/test-utils/MockAuthContextValue";
import mockUser from "@/test-utils/MockFirebaseUser";
import { firestoreError, mockFirestore } from "@/test-utils/mockFirestore";
import { mockUserPlant } from "@/test-utils/MockPlant";
import { renderWithProviders } from "@/test-utils/renderWithProviders";

jest.mock("@/helpers/notifications/registerWithExplanation", () => ({
  registerWithExplanation: jest.fn(async () => null),
}));

const fern: IUserPlant = {
  ...mockUserPlant,
  id: "fern",
  custom_name: "Fern",
  custom_watering_schedule: 7,
};
const cactus: IUserPlant = { ...fern, id: "cactus", custom_name: "Cactus" };

let actions: ReturnType<typeof useWateringActions>;
const Actions = () => {
  actions = useWateringActions();
  return <View />;
};

const app = (signedIn: boolean) => (
  <AuthContext.Provider
    value={{ ...mockAuthContextValue, user: signedIn ? mockUser : null }}
  >
    <UndoProvider>
      <Actions />
    </UndoProvider>
  </AuthContext.Provider>
);
const renderActions = (signedIn = true) =>
  renderWithProviders(app(signedIn), {
    store: setupStore({ userPlants: [fern, cactus] }),
  });

const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe("Given someone waters from the app", () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockFirestore.batchCommit.mockResolvedValue(undefined);
    mockFirestore.update.mockResolvedValue(undefined);
    jest
      .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
      .mockResolvedValue(false);
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("When they water one plant", () => {
    it("Then it shows as watered at once, with an offer to undo", async () => {
      const { store } = renderActions();

      act(() => actions.water(fern));

      expect(screen.getByText("Watered Fern")).toBeOnTheScreen();
      expect(store.getState().userPlants[0].last_watered_by).toBe("user1");
      await advance(0);
      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(1);
    });
  });

  describe("When they tap twice by accident", () => {
    it("Then one watering is saved", async () => {
      renderActions();

      act(() => {
        actions.water(fern);
        actions.water(fern);
      });
      await advance(0);

      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(1);
    });

    it("Then a later tap still counts", async () => {
      renderActions();

      act(() => actions.water(fern));
      await advance(DOUBLE_TAP_MS);
      act(() => actions.water(fern));
      await advance(0);

      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(2);
    });
  });

  describe("When they water another plant straight after", () => {
    it("Then it counts once the first tap is over", async () => {
      renderActions();

      act(() => actions.water(fern));
      await advance(ANY_TAP_MS);
      act(() => actions.water(cactus));

      expect(screen.getByText("Watered Cactus")).toBeOnTheScreen();
      await advance(0);
    });
  });

  describe("When they undo without a connection, then water another plant", () => {
    it("Then that one can be undone too, straight away", async () => {
      mockFirestore.batchCommit.mockReturnValue(new Promise(() => {}));
      renderActions();
      act(() => actions.water(fern));
      await user.press(screen.getByRole("button", { name: "Undo" }));
      await advance(ANY_TAP_MS);

      act(() => actions.water(cactus));
      await user.press(screen.getByRole("button", { name: "Undo" }));

      expect(screen.queryByText("Watered Cactus")).not.toBeOnTheScreen();
      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(4);
    });

    it("Then the same plant can be watered again within the double-tap time", async () => {
      mockFirestore.batchCommit.mockReturnValue(new Promise(() => {}));
      renderActions();
      act(() => actions.water(fern));
      await user.press(screen.getByRole("button", { name: "Undo" }));
      await advance(ANY_TAP_MS);

      act(() => actions.water(fern));

      expect(screen.getByText("Watered Fern")).toBeOnTheScreen();
    });
  });

  describe("When they sign out", () => {
    it("Then the bar goes away", async () => {
      const { rerender } = renderActions();
      act(() => actions.water(fern));
      await advance(0);

      rerender(app(false));

      expect(screen.queryByText("Watered Fern")).not.toBeOnTheScreen();
    });

    it("Then an undo that fails afterwards doesn't bring it back", async () => {
      let fail: () => void = () => {};
      mockFirestore.transactionGet.mockReturnValue(
        new Promise(
          (_, reject) => (fail = () => reject(firestoreError("unavailable")))
        )
      );
      const { rerender } = renderActions();
      act(() => actions.water(fern));
      await advance(0);
      await user.press(screen.getByRole("button", { name: "Undo" }));

      rerender(app(false));
      fail();
      await advance(0);

      expect(screen.queryByText("Watered Fern")).not.toBeOnTheScreen();
      expect(Alert.alert).not.toHaveBeenCalled();
    });
  });

  describe("When they water several at once", () => {
    it("Then it is one save and one message", async () => {
      renderActions();

      act(() => actions.waterAll([fern, cactus]));
      await advance(0);

      expect(screen.getByText("Watered 2 plants")).toBeOnTheScreen();
      expect(mockFirestore.batchUpdate).toHaveBeenCalledTimes(2);
      expect(mockFirestore.batchCommit).toHaveBeenCalledTimes(1);
    });
  });

  describe("When they press Undo", () => {
    it("Then the old values are put back and the bar closes", async () => {
      mockFirestore.transactionGet.mockImplementation(async () => ({
        data: () => ({
          ...fern,
          ...mockFirestore.batchUpdate.mock.calls[0][1],
        }),
      }));
      renderActions();
      act(() => actions.water(fern));
      await advance(0);

      await user.press(screen.getByRole("button", { name: "Undo" }));

      expect(mockFirestore.transactionUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ id: "fern" }),
        expect.objectContaining({ last_watered_date: null })
      );
      expect(screen.queryByText("Watered Fern")).not.toBeOnTheScreen();
      expect(registerWithExplanation).not.toHaveBeenCalled();
    });

    it("Then they're told if someone has changed the plant since", async () => {
      mockFirestore.transactionGet.mockResolvedValue({
        data: () => ({ ...fern, last_watered_date: 1 }),
      });
      renderActions();
      act(() => actions.water(fern));
      await advance(0);

      await user.press(screen.getByRole("button", { name: "Undo" }));

      expect(Alert.alert).toHaveBeenCalledWith(
        "Not everything was undone",
        "Someone has changed these since: Fern."
      );
    });

    it("Then it stays on offer if it couldn't be done", async () => {
      mockFirestore.transactionGet.mockRejectedValue(
        firestoreError("unavailable")
      );
      renderActions();
      act(() => actions.water(fern));
      await advance(0);

      await user.press(screen.getByRole("button", { name: "Undo" }));

      expect(Alert.alert).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Watered Fern")).toBeOnTheScreen();
    });
  });

  describe("When the bar's time is up", () => {
    it("Then it closes and asks about reminders", async () => {
      renderActions();
      act(() => actions.water(fern));

      await advance(UNDO_MS);

      expect(screen.queryByText("Watered Fern")).not.toBeOnTheScreen();
      expect(registerWithExplanation).toHaveBeenCalledWith("user1");
    });

    it("Then it stays for someone using a screen reader", async () => {
      jest
        .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
        .mockResolvedValue(true);
      renderActions();
      await advance(0);
      act(() => actions.water(fern));

      await advance(UNDO_MS * 2);

      expect(screen.getByText("Watered Fern")).toBeOnTheScreen();
    });
  });

  describe("When a screen reader is turned on while the bar shows", () => {
    it("Then the bar stays", async () => {
      const listen = jest.spyOn(AccessibilityInfo, "addEventListener");
      renderActions();
      act(() => actions.water(fern));

      const changes = listen.mock.calls as unknown as [
        string,
        (enabled: boolean) => void,
      ][];
      const [, onChange] = changes.filter(
        ([event]) => event === "screenReaderChanged"
      )[0];
      act(() => onChange(true));
      await advance(UNDO_MS * 2);

      expect(screen.getByText("Watered Fern")).toBeOnTheScreen();
    });
  });

  describe("When the phone is offline", () => {
    it("Then the bar says it will sync", async () => {
      mockFirestore.batchCommit.mockReturnValue(new Promise(() => {}));
      renderActions();
      act(() => actions.water(fern));

      await advance(QUEUED_WRITE_GRACE_MS);

      expect(
        screen.getByText(
          "Saved on this phone. It will sync when you're online."
        )
      ).toBeOnTheScreen();
    });
  });

  describe("When a plant can't be saved", () => {
    it("Then they're told which one, and the bar goes away", async () => {
      mockFirestore.batchCommit.mockRejectedValue(
        firestoreError("permission-denied")
      );
      renderActions();

      act(() => actions.water(fern));
      await advance(0);

      expect(Alert.alert).toHaveBeenCalledWith(
        "Couldn't log the watering",
        "These weren't saved: Fern. Please try again.",
        expect.anything()
      );
      expect(screen.queryByText("Watered Fern")).not.toBeOnTheScreen();
    });
  });

  describe("When nobody is signed in", () => {
    it("Then nothing is saved", () => {
      renderActions(false);

      act(() => actions.water(fern));

      expect(mockFirestore.batchCommit).not.toHaveBeenCalled();
      expect(Alert.alert).toHaveBeenCalledTimes(1);
    });
  });
});
