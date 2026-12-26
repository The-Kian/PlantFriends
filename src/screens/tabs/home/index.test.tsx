import React from "react";

import { fireEvent, screen, userEvent } from "@testing-library/react-native";

import { IUserPlant } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import {
  UndoableAction,
  UndoContext,
  UndoProvider,
} from "@/context/undo/UndoProvider";
import { quickSnooze } from "@/helpers/plants/snooze";
import mockAuthContextValue from "@/test-utils/MockAuthContextValue";
import mockUser from "@/test-utils/MockFirebaseUser";
import { mockFirestore } from "@/test-utils/mockFirestore";
import { mockUserPlant } from "@/test-utils/MockPlant";
import { renderWithProviders } from "@/test-utils/renderWithProviders";

import HomeScreen from "./index";

jest.mock("@react-navigation/native", () => {
  const actual = jest.requireActual("@react-navigation/native");
  return {
    ...actual,
    useNavigation: () => ({ navigate: jest.fn() }),
  };
});

// The cards would fetch their species after the test has finished.
jest.mock("@/hooks/plants/useMergedPlant", () => ({
  __esModule: true,
  default: () => ({ mergedPlant: null, loading: false }),
}));

describe("HomeScreen", () => {
  const renderHome = () => renderWithProviders(<HomeScreen />);

  it("displays the correct title text", () => {
    renderHome();

    expect(screen.getByText("Plant Friends!")).toBeTruthy();
  });

  it("shows the household name", () => {
    renderHome();

    expect(screen.getByText("The Flat")).toBeTruthy();
  });

  it("asks for a first plant when there are none", () => {
    renderHome();

    expect(screen.getByText("No plants yet")).toBeTruthy();
    expect(screen.getByTestId("profile-button")).toBeTruthy();
  });

  const DAY = 24 * 60 * 60 * 1000;
  const plantWith = (id: string, fields: Partial<IUserPlant>): IUserPlant => ({
    ...mockUserPlant,
    id,
    custom_name: `Plant ${id}`,
    custom_watering_schedule: 3,
    ...fields,
  });

  it("is all caught up when a plant was just watered", () => {
    renderWithProviders(<HomeScreen />, {
      preloadedState: {
        userPlants: [plantWith("a", { last_watered_date: Date.now() })],
      },
    });

    expect(screen.getByText("All caught up")).toBeTruthy();
  });

  it("never lists an as-needed plant", () => {
    renderWithProviders(<HomeScreen />, {
      preloadedState: {
        userPlants: [
          plantWith("a", {
            custom_watering_schedule: 0,
            last_watered_date: null,
          }),
        ],
      },
    });

    expect(screen.getByText("All caught up")).toBeTruthy();
  });

  it("lists overdue and never-watered plants", () => {
    renderWithProviders(<HomeScreen />, {
      preloadedState: {
        userPlants: [
          plantWith("a", { last_watered_date: Date.now() - 5 * DAY }),
          plantWith("b", { last_watered_date: null }),
          plantWith("c", { last_watered_date: Date.now() }),
        ],
      },
    });

    expect(screen.getByText("Needs watering")).toBeTruthy();
    expect(screen.getByText("Plant a")).toBeTruthy();
    expect(screen.getByText("Plant b")).toBeTruthy();
    expect(screen.queryByText("Plant c")).toBeNull();
  });

  describe("Given plants due today, tomorrow and overdue", () => {
    const perform = jest.fn((_: UndoableAction) => true);
    const renderDue = (userPlants: IUserPlant[]) =>
      renderWithProviders(
        <AuthContext.Provider
          value={{ ...mockAuthContextValue, user: mockUser }}
        >
          <UndoContext.Provider value={{ perform }}>
            <HomeScreen />
          </UndoContext.Provider>
        </AuthContext.Provider>,
        { preloadedState: { userPlants } }
      );
    const tomorrow = plantWith("c", { next_watering_date: Date.now() + DAY });

    beforeEach(() => perform.mockClear());

    describe("When Water all is pressed", () => {
      it("Then only those due by today are watered, together", async () => {
        const user = userEvent.setup();
        renderDue([
          plantWith("a", { next_watering_date: Date.now() }),
          plantWith("b", { next_watering_date: Date.now() - DAY }),
          tomorrow,
        ]);

        await user.press(
          screen.getByRole("button", {
            name: "Water all 2 plants due by today",
          })
        );

        expect(perform).toHaveBeenCalledTimes(1);
        const [{ label, writes }] = perform.mock.calls[0];
        expect(label).toBe("Watered 2 plants");
        expect(
          writes.map(({ plantId }: { plantId: string }) => plantId)
        ).toEqual(["a", "b"]);
        // Still listed, still due tomorrow.
        expect(screen.getByText("Plant c")).toBeOnTheScreen();
      });
    });

    describe("When one is snoozed until tomorrow", () => {
      it("Then the new time is saved and it stays listed, with a label", async () => {
        const user = userEvent.setup();
        renderDue([plantWith("a", { next_watering_date: Date.now() })]);

        await user.press(
          screen.getByRole("button", { name: "Snooze Plant a" })
        );
        await user.press(screen.getByRole("button", { name: "Tomorrow" }));

        const [{ kind, writes }] = perform.mock.calls[0];
        const until = quickSnooze(1);
        expect(kind).toBe("snoozed");
        expect(writes[0].written).toEqual({
          next_watering_date: until,
          snoozed_until: until,
          snoozed_by: "user1",
        });
        expect(
          screen.getByText("Snoozed until tomorrow 09:00")
        ).toBeOnTheScreen();
        expect(screen.queryByText(/Water all/)).not.toBeOnTheScreen();
      });
    });

    describe("When a housemate has snoozed one for longer", () => {
      it("Then it stays listed and says who", () => {
        const until = quickSnooze(5);
        renderDue([
          plantWith("a", {
            next_watering_date: until,
            snoozed_until: until,
            snoozed_by: "user2",
          }),
        ]);

        expect(screen.getByText(/^Snoozed until .* by Sam$/)).toBeOnTheScreen();
      });
    });

    describe("When the first Water button is tapped twice", () => {
      it("Then the plant that moves up into its place isn't watered", async () => {
        mockFirestore.batchUpdate.mockClear();
        renderWithProviders(
          <AuthContext.Provider
            value={{ ...mockAuthContextValue, user: mockUser }}
          >
            <UndoProvider>
              <HomeScreen />
            </UndoProvider>
          </AuthContext.Provider>,
          {
            preloadedState: {
              userPlants: [
                plantWith("a", { next_watering_date: Date.now() - DAY }),
                plantWith("b", { next_watering_date: Date.now() - DAY }),
              ],
            },
          }
        );
        const pressFirst = () =>
          fireEvent.press(
            screen.getAllByRole("button", { name: /^Water Plant/ })[0]
          );

        pressFirst();
        pressFirst();

        expect(await screen.findByText("Watered Plant a")).toBeOnTheScreen();
        expect(screen.queryByText("Watered Plant b")).not.toBeOnTheScreen();
        expect(mockFirestore.batchUpdate).toHaveBeenCalledTimes(1);
      });
    });

    describe("When nothing is due by today", () => {
      it("Then Water all isn't shown", () => {
        renderDue([tomorrow]);

        expect(screen.queryByText(/Water all/)).not.toBeOnTheScreen();
      });
    });
  });
});
