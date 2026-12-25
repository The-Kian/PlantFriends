import { StyleSheet } from "react-native";

import { Radius, Spacing } from "@/theme/Spacing";

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingHorizontal: Spacing.medium,
    paddingTop: Spacing.large,
    gap: Spacing.xs,
  },
});
