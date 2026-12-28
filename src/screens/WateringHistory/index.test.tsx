import { useRoute } from "@react-navigation/native";
import React from "react";

import { fireEvent, screen } from "@testing-library/react-native";

import { useWaterings } from "@/hooks/plants/useWaterings";
import { mockUserPlant } from "@/test-utils/MockPlant";
import { renderWithProviders } from "@/test-utils/renderWithProviders";

import WateringHistoryScreen from "./index";

jest.mock("@react-navigation/native", () => ({
  useRoute: jest.fn(),
  useNavigation: () => ({ goBack: jest.fn() }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/hooks/plants/useWaterings");

describe("Given every watering of a plant", () => {
  const show = (plantId: string, total = 0) => {
    jest.mocked(useRoute).mockReturnValue({
      key: "history",
      name: "WateringHistory",
      params: { plantId },
    });
    jest.mocked(useWaterings).mockImplementation((_, count) => ({
      waterings: Array.from({ length: Math.min(total, count) }, (_item, i) => ({
        id: String(i),
        at: i + 1,
        by: null,
      })),
      hasMore: total > count,
      status: "ready",
      retry: jest.fn(),
    }));
    renderWithProviders(<WateringHistoryScreen />, {
      preloadedState: { userPlants: [mockUserPlant] },
    });
  };
  const lastCount = () => jest.mocked(useWaterings).mock.lastCall?.[1];

  describe("When the end is reached", () => {
    it("Then the next page loads, until there are no more", () => {
      show(mockUserPlant.id, 40);
      const list = screen.getByTestId("watering-history-list");
      expect(lastCount()).toBe(30);

      fireEvent(list, "endReached");
      expect(lastCount()).toBe(60);

      fireEvent(list, "endReached");
      expect(lastCount()).toBe(60);
    });
  });

  describe("When the plant has been deleted", () => {
    it("Then it says so", () => {
      show("gone");
      expect(screen.getByText("Plant not found")).toBeOnTheScreen();
    });
  });
});
