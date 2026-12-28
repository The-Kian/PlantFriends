import { useState } from "react";

import { Alert, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import DayTimePicker from "@/components/ui/Input/DayTimePicker";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import { IUserPlant, IWatering } from "@/constants/IPlant";
import {
  formatWateringTime,
  withCurrentSeconds,
} from "@/helpers/plants/wateringHistory";
import { useChangeWatering } from "@/hooks/plants/useChangeWatering";
import { useTheme } from "@/hooks/utils/useTheme";

import { styles } from "./styles";

interface WateringSheetProps {
  plant: IUserPlant;
  /** The watering to change. Left out to add a past one. */
  watering?: IWatering;
  onClose: () => void;
}

/** Changes, deletes or adds a watering. Mount it to open it. */
const WateringSheet = ({ plant, watering, onClose }: WateringSheetProps) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { change, add, isSaving, problem } = useChangeWatering(plant);
  const [picked, setPicked] = useState<Date | null>(null);

  const pickedAt = picked && withCurrentSeconds(picked.getTime());
  const isFuture = pickedAt != null && pickedAt > Date.now();

  const save = async () => {
    if (!picked) return;
    // Worked out again on press: the sheet may have been open for a while.
    const at = withCurrentSeconds(picked.getTime());
    if (at > Date.now()) return;
    if (await (watering ? change(watering, at) : add(at))) onClose();
  };

  const confirmDelete = (toDelete: IWatering) =>
    Alert.alert(
      "Delete this watering?",
      "If it's the latest one, the next due date changes too.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            if (await change(toDelete, null)) onClose();
          },
        },
      ]
    );

  // Stays open while saving, so that a failure is seen.
  const close = () => {
    if (!isSaving) onClose();
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={styles.container}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close watering"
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
          <ThemedText type="subtitle">
            {watering ? formatWateringTime(watering) : "Add a past watering"}
          </ThemedText>
          <DayTimePicker
            testID="watering-picker"
            value={picked}
            start={new Date(watering?.at ?? Date.now())}
            maximumDate={new Date()}
            pickLabel={watering ? "Edit time" : "Pick a day and time"}
            changeLabel="Change the day and time"
            disabled={isSaving}
            onChange={setPicked}
          />
          {isFuture && (
            <ThemedText type="caption">
              That time hasn&apos;t come yet. Pick an earlier one.
            </ThemedText>
          )}
          {problem && (
            <ThemedText
              accessibilityLiveRegion="polite"
              style={{ color: colors.error }}
            >
              {problem}
            </ThemedText>
          )}
          {pickedAt != null && (
            <ThemedButton
              title={
                isSaving
                  ? "Saving..."
                  : `Save as ${formatWateringTime({ id: "", at: pickedAt, by: "you" })}`
              }
              disabled={isFuture || isSaving}
              onPress={save}
            />
          )}
          {watering && picked == null && (
            <ThemedButton
              title={isSaving ? "Deleting..." : "Delete"}
              icon="trash-outline"
              variant="decline"
              disabled={isSaving}
              onPress={() => confirmDelete(watering)}
            />
          )}
          <ThemedButton
            title="Cancel"
            variant="ghost"
            disabled={isSaving}
            onPress={close}
          />
        </View>
      </View>
    </Modal>
  );
};

export default WateringSheet;
