import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useState } from "react";

import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import {
  formatSnoozeEnd,
  isInQuietHours,
  isValidSnooze,
  latestSnooze,
  quickSnooze,
} from "@/helpers/plants/snooze";
import { useTheme } from "@/hooks/utils/useTheme";

import { styles } from "./styles";

interface SnoozeSheetProps {
  plantName: string;
  onPick: (until: number) => void;
  onClose: () => void;
}

const QUICK_CHOICES = [
  { label: "Tomorrow", days: 1 },
  { label: "In 2 days", days: 2 },
  { label: "In 3 days", days: 3 },
];

/** Asks when to be reminded again. Mount it to open it. */
const SnoozeSheet = ({ plantName, onPick, onClose }: SnoozeSheetProps) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // The day and time being picked, once "Pick a day and time" is pressed.
  const [picked, setPicked] = useState<Date | null>(null);

  // Android has no combined picker, so it asks for the day and then the time.
  const pickOnAndroid = (start: Date) =>
    DateTimePickerAndroid.open({
      value: start,
      mode: "date",
      minimumDate: new Date(),
      maximumDate: new Date(latestSnooze()),
      onChange: (dayEvent, day) => {
        if (dayEvent.type !== "set" || !day) return;
        DateTimePickerAndroid.open({
          value: day,
          mode: "time",
          is24Hour: true,
          onChange: (timeEvent, time) => {
            if (timeEvent.type === "set" && time) setPicked(time);
          },
        });
      },
    });

  const startPicking = () => {
    const start = picked ?? new Date(quickSnooze(1));
    if (Platform.OS === "android") pickOnAndroid(start);
    else setPicked(start);
  };

  const pickedTime = picked?.getTime();
  const isValid = pickedTime != null && isValidSnooze(pickedTime);

  // Checked again on press: the time may have passed while the sheet was open.
  const confirm = () => {
    if (pickedTime == null) return;
    if (isValidSnooze(pickedTime)) onPick(pickedTime);
    else setPicked(new Date(pickedTime));
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close snooze"
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <ThemedText type="subtitle">{`Snooze ${plantName}`}</ThemedText>
          <ThemedText type="caption">
            Moves its reminder without logging a watering.
          </ThemedText>

          {picked == null &&
            QUICK_CHOICES.map(({ label, days }) => (
              <ThemedButton
                key={label}
                title={label}
                variant="secondary"
                onPress={() => onPick(quickSnooze(days))}
              />
            ))}
          {picked != null && Platform.OS === "ios" && (
            <DateTimePicker
              testID="snooze-picker"
              value={picked}
              mode="datetime"
              display="spinner"
              minimumDate={new Date()}
              maximumDate={new Date(latestSnooze())}
              onChange={(_, date) => date && setPicked(date)}
            />
          )}
          {(picked == null || Platform.OS === "android") && (
            <ThemedButton
              title={
                picked == null
                  ? "Pick a day and time"
                  : "Change the day and time"
              }
              icon="calendar-outline"
              variant="secondary"
              onPress={startPicking}
            />
          )}

          {pickedTime != null && !isValid && (
            <ThemedText type="caption">
              That time has passed. Pick a later one.
            </ThemedText>
          )}
          {pickedTime != null && isValid && isInQuietHours(pickedTime) && (
            <ThemedText type="caption">
              Reminders aren&apos;t sent between 21:00 and 08:00, so this one
              will arrive at 08:00.
            </ThemedText>
          )}
          {pickedTime != null && (
            <ThemedButton
              title={`Snooze until ${formatSnoozeEnd(pickedTime)}`}
              disabled={!isValid}
              onPress={confirm}
            />
          )}
          <ThemedButton title="Cancel" variant="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
};

export default SnoozeSheet;
