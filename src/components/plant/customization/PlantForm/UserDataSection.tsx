import React from "react";

import { View } from "react-native";

import DatePickerField from "@/components/ui/Input/DatePickerField";
import PickerField from "@/components/ui/Input/PickerField";
import SwitchField from "@/components/ui/Input/SwitchField";
import TextInputField from "@/components/ui/Input/TextInputField";
import { IUserPlant } from "@/constants/IPlant";
import { useHousehold } from "@/context/household/HouseholdProvider";
import { LAST_WATERED_OPTIONS } from "@/helpers/plants/firstWatering";
import { AS_NEEDED } from "@/helpers/plants/wateringCalculations";

interface UserDataSectionProps {
  userData: IUserPlant;
  onUserDataChange: <K extends keyof IUserPlant>(
    field: K,
    value: IUserPlant[K]
  ) => void;
  /** Editing a plant that's already added. Sharing has its own switch there. */
  isEditing?: boolean;
  /** What the schedule will be if none is picked, in days. */
  suggestedDays?: number;
  /** Days since the last watering, or null when it isn't known. */
  lastWateredDaysAgo?: number | null;
  /** Shows "When did you last water it?" when given. */
  onLastWateredChange?: (daysAgo: number | null) => void;
}

const UserDataSection = ({
  userData,
  onUserDataChange,
  isEditing = false,
  suggestedDays,
  lastWateredDaysAgo = null,
  onLastWateredChange,
}: UserDataSectionProps) => {
  const { household } = useHousehold();
  const hasHousemates = (household?.memberIds.length ?? 0) > 1;

  const scheduleOptions: { label: string; days: number }[] = [
    { label: "Daily", days: 1 },
    { label: "Every 3 days", days: 3 },
    { label: "Weekly", days: 7 },
    { label: "Bi-weekly", days: 14 },
    { label: "Monthly", days: 30 },
    { label: "As needed (check soil)", days: AS_NEEDED },
  ];

  const scheduleLabels = scheduleOptions.map((o) => o.label);

  const selectedScheduleLabel = (() => {
    const current = userData?.custom_watering_schedule;
    if (current == null) return ""; // no custom schedule selected
    const match = scheduleOptions.find((o) => o.days === current);
    return match ? match.label : "";
  })();

  return (
    <View>
      <TextInputField
        label="Nickname"
        maxLength={100}
        value={userData?.custom_name || ""}
        onChangeText={(text) => onUserDataChange("custom_name", text)}
      />
      <DatePickerField
        label="Date Added"
        date={userData?.date_added ? new Date(userData.date_added) : new Date()}
        onDateChange={(date) => onUserDataChange("date_added", date.getTime())}
      />
      <PickerField
        label="Location"
        value={userData?.houseLocation || ""}
        onValueChange={(location) =>
          onUserDataChange("houseLocation", location)
        }
        options={[
          "Kitchen",
          "Living Room",
          "Bedroom",
          "Bathroom",
          "Office",
          "Balcony",
          "Garden",
        ]}
        placeholder="Select a location"
      />
      <PickerField
        label="Watering Schedule"
        value={selectedScheduleLabel}
        onValueChange={(label) => {
          const found = scheduleOptions.find((o) => o.label === label);
          onUserDataChange(
            "custom_watering_schedule",
            found ? found.days : null
          );
        }}
        options={scheduleLabels}
        placeholder={
          suggestedDays
            ? `Suggested: every ${suggestedDays} days`
            : "Select a watering schedule"
        }
      />
      {onLastWateredChange && (
        <PickerField
          label="When did you last water it?"
          value={
            LAST_WATERED_OPTIONS.find((o) => o.daysAgo === lastWateredDaysAgo)
              ?.label ?? ""
          }
          onValueChange={(label) =>
            onLastWateredChange(
              LAST_WATERED_OPTIONS.find((o) => o.label === label)?.daysAgo ??
                null
            )
          }
          options={LAST_WATERED_OPTIONS.map((o) => o.label)}
          placeholder="Not sure"
        />
      )}
      <TextInputField
        label="Notes"
        multiline
        maxLength={2000}
        placeholder="Repotted in May, likes the east window..."
        value={userData?.custom_notes || ""}
        onChangeText={(text) => onUserDataChange("custom_notes", text)}
      />
      <SwitchField
        label="Reminders for this plant"
        description="Tells whoever looks after it when it needs water."
        value={userData?.reminders_enabled !== false}
        onValueChange={(on) => onUserDataChange("reminders_enabled", on)}
      />
      {hasHousemates && !isEditing && (
        <SwitchField
          label="Shared with the household"
          description="Everyone in the household gets its reminders."
          value={userData?.shared ?? false}
          onValueChange={(shared) => onUserDataChange("shared", shared)}
        />
      )}
    </View>
  );
};

export default UserDataSection;
