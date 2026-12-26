import { Ionicons } from "@expo/vector-icons";
import React from "react";

import { View, StyleSheet } from "react-native";

import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import { snoozeMessage } from "@/helpers/plants/snooze";
import {
  MILLIS_PER_DAY,
  type WateringUrgency,
} from "@/helpers/plants/wateringCalculations";
import { getWateringProgress } from "@/helpers/plants/wateringProgress";
import { useTheme } from "@/hooks/utils/useTheme";
import { type ThemeColors } from "@/theme/Colors";

interface WateringPredictionProps {
  lastWatered: number | null;
  /** Who logged the last watering, shown as "by Sam". */
  lastWateredBy?: string | null;
  wateringFrequency?: number | null;
  customSchedule?: number | null;
  /** The plant's stored due date, which its reminder is planned from. */
  nextWatering?: number | null;
  snoozedUntil?: number | null;
  /** Who snoozed it, shown as "by Sam". */
  snoozedBy?: string | null;
  /** Picks a sensible default when the species has no watering frequency. */
  scientificNames?: string[];
  /** Left out when this person may not water the plant. */
  onLogWatering?: () => void;
}

export function WateringPrediction({
  lastWatered,
  lastWateredBy,
  wateringFrequency,
  customSchedule,
  nextWatering,
  snoozedUntil,
  snoozedBy,
  scientificNames,
  onLogWatering,
}: WateringPredictionProps) {
  const { colors, radius, shadow } = useTheme();
  const wateringProgress = getWateringProgress({
    custom_watering_schedule: customSchedule ?? null,
    watering_frequency: wateringFrequency ?? null,
    last_watered_date: lastWatered ?? null,
    next_watering_date: nextWatering ?? null,
    snoozed_until: snoozedUntil ?? null,
    scientific_name: scientificNames,
  });

  const cardStyle = [
    styles.container,
    shadow,
    {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.large,
    },
  ];

  const header = (
    <View style={styles.header}>
      <View
        style={[
          styles.headerIcon,
          { backgroundColor: colors.waterMuted, borderRadius: radius.pill },
        ]}
      >
        <Ionicons name="water" size={18} color={colors.water} />
      </View>
      <ThemedText type="subtitle" style={styles.headerText}>
        Watering Schedule
      </ThemedText>
    </View>
  );

  const statusText =
    wateringProgress.snoozedUntil != null
      ? snoozeMessage(wateringProgress.snoozedUntil, snoozedBy)
      : wateringProgress.status.message;

  if (!wateringProgress.lastWatered) {
    return (
      <View style={cardStyle}>
        {header}
        <ThemedText
          style={[styles.notWateredText, { color: colors.textMuted }]}
        >
          This plant hasn't been watered yet
        </ThemedText>
        {wateringProgress.snoozedUntil != null && (
          <ThemedText
            style={[styles.notWateredText, { color: colors.textMuted }]}
          >
            {statusText}
          </ThemedText>
        )}
        {onLogWatering && (
          <ThemedButton
            title="Log First Watering"
            onPress={onLogWatering}
            icon="water-outline"
            variant="accept"
          />
        )}
      </View>
    );
  }

  const {
    nextWateringDate,
    status,
    progressPercent,
    frequencyInDays,
    lastWatered: lastWateredDate,
  } = wateringProgress;

  const urgencyColor = getUrgencyColor(status.urgency, colors);
  const needsWater =
    status.urgency === "urgent" || status.urgency === "overdue";

  const rows: [string, string][] = [
    [
      "Last watered",
      lastWateredBy
        ? `${formatDate(lastWateredDate)}, by ${lastWateredBy}`
        : formatDate(lastWateredDate),
    ],
    [
      "Next watering",
      nextWateringDate ? formatDate(nextWateringDate) : "Not scheduled",
    ],
    [
      "Frequency",
      frequencyInDays > 0
        ? `Every ${frequencyInDays} day${frequencyInDays === 1 ? "" : "s"}`
        : "As needed",
    ],
  ];

  return (
    <View style={cardStyle}>
      {header}

      {statusText ? (
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: needsWater
                ? colors.errorMuted
                : colors.surfaceMuted,
              borderRadius: radius.small,
            },
          ]}
        >
          <ThemedText style={[styles.statusText, { color: urgencyColor }]}>
            {statusText}
          </ThemedText>
        </View>
      ) : null}

      <View
        style={[
          styles.progressBarContainer,
          { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <View
          style={[
            styles.progressBarFill,
            { width: progressPercent, backgroundColor: urgencyColor },
          ]}
        />
      </View>

      {rows.map(([label, value]) => (
        <View key={label} style={styles.infoRow}>
          <ThemedText style={[styles.label, { color: colors.textMuted }]}>
            {label}
          </ThemedText>
          <ThemedText style={styles.value}>{value}</ThemedText>
        </View>
      ))}

      {onLogWatering && (
        <ThemedButton
          title="Log Watering"
          onPress={onLogWatering}
          icon="water-outline"
          variant={needsWater ? "accept" : "secondary"}
          additionalStyle={styles.button}
        />
      )}
    </View>
  );
}

export function getUrgencyColor(
  urgency: WateringUrgency,
  colors: ThemeColors
): string {
  switch (urgency) {
    case "overdue":
    case "urgent":
      return colors.error;
    case "soon":
      return colors.warning;
    case "ok":
      return colors.success;
    default:
      return colors.text;
  }
}

/** Short relative description, e.g. "Watered today" / "Watered 3 days ago". */
export function formatLastWatered(
  epochMs: number | null,
  now: number = Date.now(),
  by?: string | null
): string {
  if (!epochMs) {
    return "Not watered yet";
  }
  const days = Math.floor((now - epochMs) / MILLIS_PER_DAY);
  const when =
    days <= 0
      ? "Watered today"
      : days === 1
        ? "Watered yesterday"
        : `Watered ${days} days ago`;
  return by ? `${when} by ${by}` : when;
}

function formatDate(epochMs: number): string {
  const dateObj = new Date(epochMs);
  return dateObj.toLocaleDateString("en-GB", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  headerIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    fontSize: 18,
  },
  statusPill: {
    paddingVertical: 8,
    alignItems: "center",
  },
  statusText: {
    fontSize: 15,
    fontWeight: "700",
  },
  progressBarContainer: {
    height: 6,
    borderRadius: 99,
    overflow: "hidden",
    marginBottom: 4,
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 99,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  label: {
    fontSize: 15,
  },
  value: {
    fontSize: 15,
    fontWeight: "600",
  },
  button: {
    marginTop: 8,
  },
  notWateredText: {
    textAlign: "center",
    marginVertical: 8,
  },
});
