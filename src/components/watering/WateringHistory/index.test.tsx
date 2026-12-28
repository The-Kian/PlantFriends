import React from "react";

import { screen, userEvent } from "@testing-library/react-native";

import { AuthContext } from "@/context/auth/AuthProvider";
import { useWaterings } from "@/hooks/plants/useWaterings";
import mockAuthContextValue from "@/test-utils/MockAuthContextValue";
import mockUser from "@/test-utils/MockFirebaseUser";
import { mockUserPlant } from "@/test-utils/MockPlant";
import { renderWithProviders } from "@/test-utils/renderWithProviders";

import WateringHistory from "./index";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/hooks/plants/useWaterings");

const at = (day: number) => new Date(2020, 0, day, 9, 30).getTime();
const entry = (day: number, by: string | null) => ({
  id: String(day),
  at: at(day),
  by,
});

describe("Given the watering history on a plant's page", () => {
  const retry = jest.fn();
  const show = (state: Partial<ReturnType<typeof useWaterings>> = {}) => {
    jest.mocked(useWaterings).mockReturnValue({
      waterings: [],
      hasMore: false,
      status: "ready",
      retry,
      ...state,
    });
    renderWithProviders(
      <AuthContext.Provider value={{ ...mockAuthContextValue, user: mockUser }}>
        <WateringHistory plant={mockUserPlant} />
      </AuthContext.Provider>
    );
  };

  beforeEach(() => jest.clearAllMocks());

  describe("When there are waterings", () => {
    it("Then each says when and who, as far as that is known", () => {
      show({
        waterings: [
          entry(4, "user1"),
          entry(3, "user2"),
          entry(2, "gone"),
          entry(1, null),
        ],
      });

      [
        "Sat 4 Jan 2020, 09:30, You",
        "Fri 3 Jan 2020, 09:30, Sam",
        "Thu 2 Jan 2020, 09:30, Former housemate",
        "Wed 1 Jan 2020",
      ].forEach((label) =>
        expect(screen.getByLabelText(label)).toBeOnTheScreen()
      );
      expect(
        screen.queryByRole("button", { name: "See all waterings" })
      ).not.toBeOnTheScreen();
    });
  });

  describe("When one of them is pressed", () => {
    it("Then your own opens to be changed, and a housemate's doesn't", async () => {
      show({ waterings: [entry(4, "user1"), entry(3, "user2")] });

      expect(
        screen.queryByRole("button", { name: /Sam$/ })
      ).not.toBeOnTheScreen();
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: /You$/ }));

      expect(
        screen.getByRole("button", { name: "Edit time" })
      ).toBeOnTheScreen();
    });
  });

  describe("When there are more than fit", () => {
    it("Then See all opens the whole list", async () => {
      show({ waterings: [entry(4, "user1")], hasMore: true });

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "See all waterings" }));

      expect(mockNavigate).toHaveBeenCalledWith("WateringHistory", {
        plantId: mockUserPlant.id,
      });
    });
  });

  describe("When there is nothing to list", () => {
    it("Then loading, empty and failed each say so", async () => {
      show({ status: "loading" });
      expect(
        screen.getByLabelText("Loading the watering history")
      ).toBeOnTheScreen();
      screen.unmount();

      show();
      expect(screen.getByText("No waterings yet")).toBeOnTheScreen();
      screen.unmount();

      show({ status: "error" });
      expect(screen.queryByText("No waterings yet")).not.toBeOnTheScreen();
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "Try again" }));
      expect(retry).toHaveBeenCalledTimes(1);
    });
  });
});
