import { StyleSheet } from "react-native";

import { Spacing } from "@/theme/Spacing";

export const ROW_HEIGHT = 44;

export const styles = StyleSheet.create({
  row: {
    minHeight: ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.small,
    paddingVertical: Spacing.small,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  when: {
    flexShrink: 0,
    maxWidth: "70%",
  },
  who: {
    flexShrink: 1,
    textAlign: "right",
  },
});
