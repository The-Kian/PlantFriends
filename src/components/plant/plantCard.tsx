import { Ionicons } from "@expo/vector-icons";
import React, { useContext, useState } from "react";

import { Alert, Image, Pressable, StyleSheet, View } from "react-native";

import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import { IUserPlant, IUserPlantMerged } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { useHousehold } from "@/context/household/HouseholdProvider";
import { canRemovePlant } from "@/helpers/plants/permissions";
import { snoozeMessage } from "@/helpers/plants/snooze";
import { getWateringProgress } from "@/helpers/plants/wateringProgress";
import useMergedPlant from "@/hooks/plants/useMergedPlant";
import { useWateringActions } from "@/hooks/plants/useWateringActions";
import { useTheme } from "@/hooks/utils/useTheme";

import {
  formatLastWatered,
  getUrgencyColor,
} from "../watering/WateringPrediction";

interface PlantCardProps {
  plant: IUserPlant | IUserPlantMerged;
  onPress: () => void;
  onDelete: (plant: IUserPlant | IUserPlantMerged) => void;
  /** Offers Snooze. Only where due plants are listed. */
  onSnooze?: () => void;
}

const PlantCard = ({ plant, onPress, onDelete, onSnooze }: PlantCardProps) => {
  const { colors, radius, shadow } = useTheme();
  const { mergedPlant, unavailable } = useMergedPlant(plant);
  const { user } = useContext(AuthContext);
  const { household, memberName } = useHousehold();
  const { water, canWater } = useWateringActions();
  const [imageFailed, setImageFailed] = useState(false);

  const displayName = plant.custom_name || mergedPlant?.name || "Unnamed Plant";
  const imageUri =
    (plant as IUserPlantMerged).images?.[0] || mergedPlant?.images?.[0] || null;
  const { status, progressPercent, lastWatered, snoozedUntil } =
    getWateringProgress(plant, mergedPlant);
  const urgencyColor = getUrgencyColor(status.urgency, colors);

  // "Watered 2 days ago by Sam" when a housemate did it.
  const wateredBy =
    plant.last_watered_by && plant.last_watered_by !== user?.uid
      ? (plant.last_watered_by_name ?? memberName(plant.last_watered_by))
      : null;
  const lastWateredText = formatLastWatered(lastWatered, Date.now(), wateredBy);

  const snoozedBy =
    plant.snoozed_by !== user?.uid ? memberName(plant.snoozed_by) : null;
  const statusText =
    snoozedUntil != null
      ? snoozeMessage(snoozedUntil, snoozedBy)
      : status.message;

  // "Shared", or "Sam's" for a housemate's own plant. Nothing when you live alone.
  const hasHousemates = (household?.memberIds.length ?? 0) > 1;
  const ownerName =
    !plant.shared && plant.addedBy && plant.addedBy !== user?.uid
      ? memberName(plant.addedBy)
      : null;
  const badge = !hasHousemates
    ? null
    : plant.shared
      ? "Shared"
      : ownerName
        ? `${ownerName}'s`
        : null;

  // The buttons sit beside the tappable area, not inside it: a screen reader
  // on iOS can't reach a button within a button.
  return (
    <View
      style={[
        styles.card,
        shadow,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.large,
        },
      ]}
    >
      <View style={styles.row}>
        <Pressable
          onPress={onPress}
          accessibilityLabel={[displayName, badge, statusText, lastWateredText]
            .filter(Boolean)
            .join(". ")}
          accessibilityRole="button"
          style={({ pressed }) => [styles.details, pressed && styles.pressed]}
        >
          {imageUri && !imageFailed ? (
            <Image
              source={{ uri: imageUri }}
              onError={() => setImageFailed(true)}
              style={[styles.image, { borderRadius: radius.medium }]}
            />
          ) : (
            <View
              style={[
                styles.image,
                styles.imagePlaceholder,
                {
                  backgroundColor: colors.primaryMuted,
                  borderRadius: radius.medium,
                },
              ]}
            >
              <Ionicons name="leaf" size={26} color={colors.primary} />
            </View>
          )}
          <View style={styles.info}>
            <View style={styles.nameRow}>
              <ThemedText style={styles.plantName} numberOfLines={1}>
                {displayName}
              </ThemedText>
              {badge ? (
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: plant.shared
                        ? colors.primaryMuted
                        : colors.surfaceMuted,
                      borderRadius: radius.pill,
                    },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.badgeText,
                      {
                        color: plant.shared ? colors.primary : colors.textMuted,
                      },
                    ]}
                  >
                    {badge}
                  </ThemedText>
                </View>
              ) : null}
            </View>
            {statusText ? (
              <ThemedText
                style={[styles.status, { color: urgencyColor }]}
                numberOfLines={snoozedUntil != null ? 2 : 1}
              >
                {statusText}
              </ThemedText>
            ) : null}
            <ThemedText
              style={[styles.meta, { color: colors.textMuted }]}
              numberOfLines={1}
            >
              {lastWateredText}
            </ThemedText>
            {unavailable ? (
              <ThemedText
                style={[styles.meta, { color: colors.textMuted }]}
                numberOfLines={1}
              >
                Details unavailable offline
              </ThemedText>
            ) : null}
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  { width: progressPercent, backgroundColor: urgencyColor },
                ]}
              />
            </View>
          </View>
        </Pressable>
        {canRemovePlant(plant, user?.uid) && (
          <Pressable
            accessibilityLabel={`Delete ${displayName}`}
            accessibilityRole="button"
            hitSlop={10}
            onPress={() =>
              Alert.alert(
                `Delete ${displayName}?`,
                "Its watering history goes too. This can't be undone.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => onDelete(plant),
                  },
                ]
              )
            }
            style={({ pressed }) => [
              styles.deleteButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="trash-outline" size={20} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {canWater(plant) && (
        <View style={styles.actions}>
          <ThemedButton
            title="Water"
            icon="water-outline"
            variant="secondary"
            accessibilityLabel={`Water ${displayName}`}
            onPress={() => water(plant, mergedPlant)}
            additionalStyle={styles.action}
          />
          {onSnooze && (
            <ThemedButton
              title="Snooze"
              icon="time-outline"
              variant="ghost"
              accessibilityLabel={`Snooze ${displayName}`}
              onPress={onSnooze}
              additionalStyle={styles.action}
            />
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 12,
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  details: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  action: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  pressed: {
    opacity: 0.8,
  },
  image: {
    width: 56,
    height: 56,
  },
  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    gap: 1,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
  },
  plantName: {
    flexShrink: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "600",
  },
  status: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  meta: {
    fontSize: 12,
    lineHeight: 16,
  },
  progressTrack: {
    height: 5,
    width: "100%",
    borderRadius: 99,
    overflow: "hidden",
    marginTop: 6,
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
  },
  deleteButton: {
    padding: 6,
  },
});

export default PlantCard;
