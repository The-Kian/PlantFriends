import { NavigationProp, useNavigation } from "@react-navigation/native";
import { useContext, useState } from "react";

import { View } from "react-native";

import { RootStackParamList } from "@/components/navigation/types";
import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import HistoryStatus from "@/components/watering/HistoryStatus";
import WateringRow from "@/components/watering/WateringRow";
import WateringSheet from "@/components/watering/WateringSheet";
import { IUserPlant, IWatering } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { canChangeWatering, canWaterPlant } from "@/helpers/plants/permissions";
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
  const uid = useContext(AuthContext).user?.uid;
  const [open, setOpen] = useState<IWatering | "new" | null>(null);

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
        <WateringRow
          key={watering.id}
          watering={watering}
          onPress={
            canChangeWatering(plant, watering, uid)
              ? () => setOpen(watering)
              : undefined
          }
        />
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
      {canWaterPlant(plant, uid) && (
        <ThemedButton
          title="Add a past watering"
          icon="add"
          variant="ghost"
          onPress={() => setOpen("new")}
        />
      )}
      {open && (
        <WateringSheet
          plant={plant}
          watering={open === "new" ? undefined : open}
          onClose={() => setOpen(null)}
        />
      )}
    </View>
  );
};

export default WateringHistory;
