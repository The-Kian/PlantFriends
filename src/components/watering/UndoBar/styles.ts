import { StyleSheet } from "react-native";

import { Spacing } from "@/theme/Spacing";

/** Clears the tab bar, which sits above the bottom safe area. */
export const TAB_BAR_CLEARANCE = 60;

export const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: Spacing.medium,
    right: Spacing.medium,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.small,
    paddingLeft: Spacing.medium,
    paddingRight: Spacing.xs,
    paddingVertical: Spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
    paddingVertical: Spacing.small,
  },
  label: {
    fontWeight: "600",
  },
  button: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.small,
  },
  undo: {
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.6,
  },
});
