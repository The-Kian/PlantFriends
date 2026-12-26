import { Alert } from "react-native";

import {
  render,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { IUserPlant } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import mockAuthContextValue from "@/test-utils/MockAuthContextValue";
import mockUser from "@/test-utils/MockFirebaseUser";
import { mockPlant } from "@/test-utils/MockPlant";

import PlantCustomizationModal from "./index";

const mockOnClose = jest.fn();
const mockOnSave = jest.fn();

const renderComponent = (plant = mockPlant, userPlant?: IUserPlant) => {
  return render(
    <AuthContext.Provider value={{ ...mockUser, ...mockAuthContextValue }}>
      <PlantCustomizationModal
        plant={plant}
        userPlant={userPlant}
        onClose={mockOnClose}
        onSave={mockOnSave}
        displayUserPlantData={false}
        isAddingNewPlant={false}
      />
    </AuthContext.Provider>
  );
};

describe("PlantCustomizationModal", () => {
  beforeEach(() => {
    mockOnClose.mockClear();
    mockOnSave.mockClear();
  });

  it("renders correctly", () => {
    renderComponent();
    expect(screen.getByText("Customize Plant")).toBeOnTheScreen();
  });

  it("closes straight away from the backdrop when nothing was typed", () => {
    renderComponent();
    fireEvent.press(screen.getByLabelText("Dismiss"));
    expect(mockOnClose).toHaveBeenCalled();
  });

  it("asks before discarding from the backdrop once something was typed", () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    renderComponent();
    fireEvent.changeText(screen.getByLabelText("Name input field"), "Monty");
    fireEvent.press(screen.getByLabelText("Dismiss"));

    expect(mockOnClose).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(
      "Discard this plant?",
      expect.any(String),
      expect.any(Array)
    );
    const buttons = alert.mock.calls[0][2] as {
      text: string;
      onPress?: () => void;
    }[];
    buttons.find((b) => b.text === "Discard")?.onPress?.();
    expect(mockOnClose).toHaveBeenCalled();
    alert.mockRestore();
  });

  it("calls onClose when the Close button is pressed", () => {
    renderComponent();
    fireEvent.press(screen.getByText("Close"));
    expect(mockOnClose).toHaveBeenCalled();
  });

  it("calls onSave with correct arguments when the Save button is pressed", async () => {
    renderComponent();
    fireEvent.press(screen.getByText("Save"));
    await waitFor(() => {
      expect(mockOnSave).toHaveBeenCalledWith(
        expect.objectContaining({
          id: expect.any(String),
          userId: "user1",
          plantId: "1",
          custom_attributes: expect.objectContaining({}),
        }),
        mockPlant
      );
    });
    expect(mockOnClose).toHaveBeenCalled();
  });

  it("stays open when the save fails", async () => {
    mockOnSave.mockResolvedValueOnce(false);
    renderComponent();
    fireEvent.press(screen.getByText("Save"));
    await waitFor(() => expect(mockOnSave).toHaveBeenCalled());
    await mockOnSave.mock.results[0].value;
    await Promise.resolve();
    expect(mockOnClose).not.toHaveBeenCalled();
  });

  it("keeps what's typed for a plant added by hand, and plans its first reminder", async () => {
    render(
      <AuthContext.Provider value={mockAuthContextValue}>
        <PlantCustomizationModal
          onClose={mockOnClose}
          onSave={mockOnSave}
          displayUserPlantData
          isAddingNewPlant
        />
      </AuthContext.Provider>
    );
    fireEvent.changeText(screen.getByLabelText("Name input field"), "Fern");
    fireEvent(
      screen.getByLabelText("When did you last water it? input field"),
      "onValueChange",
      "Yesterday"
    );
    expect(screen.getByLabelText("Name input field")).toHaveDisplayValue(
      "Fern"
    );

    fireEvent.press(screen.getByText("Save"));
    await waitFor(() => expect(mockOnSave).toHaveBeenCalled());
    const [userPlant, plant] = mockOnSave.mock.calls[0];
    expect(plant.name).toBe("Fern");
    const days =
      (userPlant.next_watering_date - userPlant.last_watered_date) / 86_400_000;
    expect(Math.round(days)).toBe(7);
  });
});
