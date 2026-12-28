import { StyleSheet } from "react-native";

import { Spacing } from "@/theme/Spacing";

export const ROW_HEIGHT = 44;

export const styles = StyleSheet.create({
  row: {
    minHeight: ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.small,
    paddingVertical: Spacing.small,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.7,
  },
  when: {
    flexShrink: 0,
    maxWidth: "70%",
  },
  who: {
    flex: 1,
    textAlign: "right",
  },
});
