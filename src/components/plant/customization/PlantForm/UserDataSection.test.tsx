import React from "react";

import { render, fireEvent, screen } from "@testing-library/react-native";

import UserDataSection from "@/components/plant/customization/PlantForm/UserDataSection";

const mockUserData = {
  custom_name: "Test Plant",
  id: "123",
  userId: "456",
  plantId: "789",
};

const mockOnUserDataChange = jest.fn();

const renderComponent = (userData = mockUserData) => {
  return render(
    <UserDataSection
      userData={userData}
      onUserDataChange={mockOnUserDataChange}
    />
  );
};

describe("GeneralInfoSection", () => {
  beforeEach(() => {
    mockOnUserDataChange.mockClear();
  });

  it("renders correctly with text, number, and picker fields", () => {
    renderComponent();
    expect(screen.getByLabelText(`Nickname input field`)).toBeVisible();
    expect(screen.getByLabelText(`Date Added input field`)).toBeVisible();
    expect(screen.getByLabelText(`Location input field`)).toBeVisible();
    expect(
      screen.getByLabelText(`Watering Schedule input field`)
    ).toBeVisible();
  });

  it("updates the text input and calls onChangeText when the user types", () => {
    renderComponent();

    const textField = screen.getByLabelText("Nickname input field");
    fireEvent.changeText(textField, "New Value");

    expect(mockOnUserDataChange).toHaveBeenCalledWith(
      "custom_name",
      "New Value"
    );
  });

  it("calls onAttributeChange with correct arguments for date input", () => {
    renderComponent();

    const datePickerField = screen.getByLabelText("Date Added input field");
    const newDate = new Date(2023, 10, 1);
    fireEvent(datePickerField, "onDateChange", newDate);

    expect(mockOnUserDataChange).toHaveBeenCalledWith(
      "date_added",
      newDate.getTime()
    );
  });

  it("calls onAttributeChange with correct arguments for picker input", () => {
    renderComponent();

    const pickerField = screen.getByLabelText("Location input field");
    fireEvent(pickerField, "onValueChange", "Kitchen");
    expect(mockOnUserDataChange).toHaveBeenCalledWith(
      "houseLocation",
      "Kitchen"
    );
  });

  it("calls onAttributeChange with correct arguments for watering schedule picker", () => {
    renderComponent();

    const wateringScheduleField = screen.getByLabelText(
      "Watering Schedule input field"
    );
    fireEvent(wateringScheduleField, "onValueChange", "Weekly");

    expect(mockOnUserDataChange).toHaveBeenCalledWith(
      "custom_watering_schedule",
      7
    );
  });

  it("saves As needed as 0, not as no schedule", () => {
    renderComponent();
    fireEvent(
      screen.getByLabelText("Watering Schedule input field"),
      "onValueChange",
      "As needed (check soil)"
    );

    expect(mockOnUserDataChange).toHaveBeenCalledWith(
      "custom_watering_schedule",
      0
    );
  });

  it("asks when the plant was last watered only when it's being added", () => {
    const label = "When did you last water it? input field";
    const onLastWateredChange = jest.fn();
    const { rerender } = renderComponent();
    expect(screen.queryByLabelText(label)).toBeNull();

    rerender(
      <UserDataSection
        userData={mockUserData}
        onUserDataChange={mockOnUserDataChange}
        onLastWateredChange={onLastWateredChange}
      />
    );
    fireEvent(screen.getByLabelText(label), "onValueChange", "Yesterday");
    expect(onLastWateredChange).toHaveBeenLastCalledWith(1);
    fireEvent(screen.getByLabelText(label), "onValueChange", "");
    expect(onLastWateredChange).toHaveBeenLastCalledWith(null);
  });

  it("edits notes and the plant's reminders", () => {
    renderComponent();
    fireEvent.changeText(
      screen.getByLabelText("Notes input field"),
      "Repotted in May"
    );
    expect(mockOnUserDataChange).toHaveBeenLastCalledWith(
      "custom_notes",
      "Repotted in May"
    );

    // Reminders are on unless they were switched off.
    const reminders = screen.getByLabelText("Reminders for this plant");
    expect(reminders.props.value).toBe(true);
    fireEvent(reminders, "onValueChange", false);
    expect(mockOnUserDataChange).toHaveBeenLastCalledWith(
      "reminders_enabled",
      false
    );
  });
});
