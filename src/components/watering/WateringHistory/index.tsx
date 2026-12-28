import { NavigationProp, useNavigation } from "@react-navigation/native";

import { View } from "react-native";

import { RootStackParamList } from "@/components/navigation/types";
import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import HistoryStatus from "@/components/watering/HistoryStatus";
import WateringRow from "@/components/watering/WateringRow";
import { IUserPlant } from "@/constants/IPlant";
import { useWaterings } from "@/hooks/plants/useWaterings";
import { useTheme } from "@/hooks/utils/useTheme";

import { styles } from "./styles";

const SHOWN = 3;

interface WateringHistoryProps {
  plant: IUserPlant;
}

/** The last few waterings, on the plant's page. */
const WateringHistory = ({ plant }: WateringHistoryProps) => {
  const { colors, radius, shadow } = useTheme();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { waterings, hasMore, status, retry } = useWaterings(plant, SHOWN);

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
      <ThemedText type="label">Watering history</ThemedText>
      {waterings.map((watering) => (
        <WateringRow key={watering.id} watering={watering} />
      ))}
      <HistoryStatus
        status={status}
        isEmpty={waterings.length === 0}
        onRetry={retry}
      />
      {hasMore && (
        <ThemedButton
          title="See all"
          accessibilityLabel="See all waterings"
          variant="ghost"
          onPress={() =>
            navigation.navigate("WateringHistory", { plantId: plant.id })
          }
        />
      )}
    </View>
  );
};

export default WateringHistory;
