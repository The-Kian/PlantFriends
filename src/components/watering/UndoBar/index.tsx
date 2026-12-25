import { Ionicons } from "@expo/vector-icons";
import { type ComponentProps } from "react";

import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/ui/Text/ThemedText";
import { useTheme } from "@/hooks/utils/useTheme";
import { Spacing } from "@/theme/Spacing";

import { styles, TAB_BAR_CLEARANCE } from "./styles";

interface UndoBarProps {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  /** Saved on this phone but not on the server yet. */
  waiting: boolean;
  onUndo: () => void;
  onClose: () => void;
}

const UndoBar = ({ icon, label, waiting, onUndo, onClose }: UndoBarProps) => {
  const { colors, radius, shadow } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.bar,
        shadow,
        {
          bottom: insets.bottom + TAB_BAR_CLEARANCE + Spacing.small,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.medium,
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.water} />
      <View style={styles.text}>
        <ThemedText style={styles.label} numberOfLines={2}>
          {label}
        </ThemedText>
        {waiting && (
          <ThemedText type="caption">
            Saved on this phone. It will sync when you&apos;re online.
          </ThemedText>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Undo"
        onPress={onUndo}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <ThemedText style={[styles.undo, { color: colors.primary }]}>
          Undo
        </ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Ionicons name="close" size={20} color={colors.textMuted} />
      </Pressable>
    </View>
  );
};

export default UndoBar;
