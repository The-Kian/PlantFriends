import { RouteProp, useRoute } from "@react-navigation/native";
import { useContext, useState } from "react";
import { useSelector } from "react-redux";

import { FlatList } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackParamList } from "@/components/navigation/types";
import { EmptyState } from "@/components/ui/EmptyState";
import ScreenHeader from "@/components/ui/Views/ScreenHeader";
import { ThemedView } from "@/components/ui/Views/ThemedView";
import HistoryStatus from "@/components/watering/HistoryStatus";
import WateringRow from "@/components/watering/WateringRow";
import WateringSheet from "@/components/watering/WateringSheet";
import { IUserPlant, IWatering } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { canChangeWatering } from "@/helpers/plants/permissions";
import { useWaterings } from "@/hooks/plants/useWaterings";
import { RootState } from "@/store/store";
import { Spacing } from "@/theme/Spacing";

import { styles } from "./styles";

const PAGE_SIZE = 30;

const WateringList = ({ plant }: { plant: IUserPlant }) => {
  const insets = useSafeAreaInsets();
  const [count, setCount] = useState(PAGE_SIZE);
  const { waterings, hasMore, status, retry } = useWaterings(plant, count);
  const uid = useContext(AuthContext).user?.uid;
  const [open, setOpen] = useState<IWatering | null>(null);

  // Only once the last page has arrived, or a fast scroll asks for them all.
  const loadMore = () => {
    if (hasMore && waterings.length === count) setCount(count + PAGE_SIZE);
  };

  return (
    <>
      <FlatList
        testID="watering-history-list"
        data={waterings}
        keyExtractor={({ id }) => id}
        renderItem={({ item }) => (
          <WateringRow
            watering={item}
            onPress={
              canChangeWatering(plant, item, uid)
                ? () => setOpen(item)
                : undefined
            }
          />
        )}
        ListFooterComponent={
          <HistoryStatus
            status={status}
            isEmpty={waterings.length === 0}
            onRetry={retry}
          />
        }
        onEndReached={loadMore}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + Spacing.xxl },
        ]}
      />
      {open && (
        <WateringSheet
          plant={plant}
          watering={open}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
};

/** Every watering of one plant. */
const WateringHistoryScreen = () => {
  const { plantId } =
    useRoute<RouteProp<RootStackParamList, "WateringHistory">>().params;
  const plant = useSelector((state: RootState) =>
    state.userPlants.find(({ id }) => id === plantId)
  );

  return (
    <ThemedView style={styles.screen}>
      <ScreenHeader title="Watering history" />
      {plant ? (
        <WateringList plant={plant} />
      ) : (
        <EmptyState icon="help-circle-outline" title="Plant not found" />
      )}
    </ThemedView>
  );
};

export default WateringHistoryScreen;
