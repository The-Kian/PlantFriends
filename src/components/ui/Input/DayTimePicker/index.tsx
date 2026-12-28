import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";

import { Platform } from "react-native";

import ThemedButton from "@/components/ui/Buttons/ThemedButton";

interface DayTimePickerProps {
  /** Null until something has been picked. */
  value: Date | null;
  /** Where picking starts. */
  start: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  /** The button's text before and after something has been picked. */
  pickLabel: string;
  changeLabel: string;
  disabled?: boolean;
  onChange: (date: Date) => void;
  testID?: string;
}

/**
 * Picks a day and a time. Neither platform enforces the limits on the time, so
 * check what comes back.
 */
const DayTimePicker = ({
  value,
  start,
  minimumDate,
  maximumDate,
  pickLabel,
  changeLabel,
  disabled,
  onChange,
  testID,
}: DayTimePickerProps) => {
  // Android has no combined picker, so it asks for the day and then the time.
  const pickOnAndroid = (from: Date) =>
    DateTimePickerAndroid.open({
      value: from,
      mode: "date",
      minimumDate,
      maximumDate,
      onChange: (dayEvent, day) => {
        if (dayEvent.type !== "set" || !day) return;
        DateTimePickerAndroid.open({
          value: day,
          mode: "time",
          is24Hour: true,
          onChange: (timeEvent, time) => {
            if (timeEvent.type === "set" && time) onChange(time);
          },
        });
      },
    });

  const startPicking = () => {
    const from = value ?? start;
    if (Platform.OS === "android") pickOnAndroid(from);
    else onChange(from);
  };

  if (value && Platform.OS === "ios") {
    return (
      <DateTimePicker
        testID={testID}
        value={value}
        mode="datetime"
        display="spinner"
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        disabled={disabled}
        onChange={(_, date) => date && onChange(date)}
      />
    );
  }
  return (
    <ThemedButton
      title={value ? changeLabel : pickLabel}
      icon="calendar-outline"
      variant="secondary"
      disabled={disabled}
      onPress={startPicking}
    />
  );
};

export default DayTimePicker;
