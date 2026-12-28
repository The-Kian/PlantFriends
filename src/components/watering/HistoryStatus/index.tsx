import { ActivityIndicator, View } from "react-native";

import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import { WateringsStatus } from "@/hooks/plants/useWaterings";
import { useTheme } from "@/hooks/utils/useTheme";

import { styles } from "./styles";

interface HistoryStatusProps {
  status: WateringsStatus;
  isEmpty: boolean;
  onRetry: () => void;
}

/** What to say about a watering history besides its rows, if anything. */
const HistoryStatus = ({ status, isEmpty, onRetry }: HistoryStatusProps) => {
  const { colors } = useTheme();

  if (status === "error") {
    return (
      <View style={styles.error}>
        <ThemedText type="caption">
          {isEmpty
            ? "Couldn't load the history. Check your connection."
            : "Couldn't check for more. Some waterings may be missing."}
        </ThemedText>
        <ThemedButton title="Try again" variant="ghost" onPress={onRetry} />
      </View>
    );
  }
  if (!isEmpty) return null;
  if (status === "loading") {
    return (
      <View
        accessible
        accessibilityLabel="Loading the watering history"
        style={styles.loading}
      >
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return <ThemedText type="caption">No waterings yet</ThemedText>;
};

export default HistoryStatus;
