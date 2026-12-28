import { StyleSheet } from "react-native";

import { ROW_HEIGHT } from "@/components/watering/WateringRow/styles";
import { Spacing } from "@/theme/Spacing";

export const styles = StyleSheet.create({
  error: {
    paddingTop: Spacing.small,
  },
  loading: {
    height: ROW_HEIGHT,
    justifyContent: "center",
  },
});
