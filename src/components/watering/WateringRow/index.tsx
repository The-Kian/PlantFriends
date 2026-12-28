import { Ionicons } from "@expo/vector-icons";
import { useContext } from "react";

import { Pressable, View } from "react-native";

import { ThemedText } from "@/components/ui/Text/ThemedText";
import { IWatering } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { useHousehold } from "@/context/household/HouseholdProvider";
import { formatWateringTime } from "@/helpers/plants/wateringHistory";
import { useTheme } from "@/hooks/utils/useTheme";

import { styles } from "./styles";

interface WateringRowProps {
  watering: IWatering;
  /** Opens it to be changed. Left out when this person may not. */
  onPress?: () => void;
}

/** When a plant was watered, and by whom. */
const WateringRow = ({ watering, onPress }: WateringRowProps) => {
  const { colors } = useTheme();
  const { user } = useContext(AuthContext);
  const { memberName } = useHousehold();

  const when = formatWateringTime(watering);
  let who: string | null = null;
  if (watering.by) {
    who =
      watering.by === user?.uid
        ? "You"
        : (memberName(watering.by) ?? "Former housemate");
  }

  const label = who ? `${when}, ${who}` : when;
  const content = (
    <>
      <ThemedText style={styles.when}>{when}</ThemedText>
      {who && (
        <ThemedText type="caption" style={styles.who} numberOfLines={1}>
          {who}
        </ThemedText>
      )}
    </>
  );
  const rowStyle = [styles.row, { borderColor: colors.border }];

  // Not a disabled button, which a screen reader would call dimmed.
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={rowStyle}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Edit the time or delete it"
      style={({ pressed }) => [rowStyle, pressed && styles.pressed]}
    >
      {content}
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
};

export default WateringRow;
