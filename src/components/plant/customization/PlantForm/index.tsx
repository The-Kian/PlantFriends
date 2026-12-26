import { useContext, useEffect, useState } from "react";

import { View } from "react-native";
import uuid from "react-native-uuid";

import { useCustomizationStyles } from "@/components/plant/customization/plantCustomization.styles";
import ThemedButton from "@/components/ui/Buttons/ThemedButton";
import { ThemedText } from "@/components/ui/Text/ThemedText";
import { ThemedView } from "@/components/ui/Views/ThemedView";
import { IPlant, IUserPlant } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { firstWateringDates } from "@/helpers/plants/firstWatering";
import { getWateringFrequencyInDays } from "@/helpers/plants/wateringCalculations";

import GeneralInfoSection from "./GeneralInfoSection";
import UserDataSection from "./UserDataSection";

interface PlantFormProps {
  initialPlantData?: IPlant;
  initialUserPlantData?: IUserPlant;
  onSave: (userPlant: IUserPlant, plantData: IPlant) => Promise<void>;
  displayUserPlantData: boolean;
  isAddingNewPlant: boolean;
  /** Editing a plant that's already in the household. */
  isEditing?: boolean;
  /** Called on the first and every later change, so the sheet can ask before discarding. */
  onEdit?: () => void;
}

const PlantForm = ({
  initialPlantData,
  initialUserPlantData,
  onSave,
  displayUserPlantData,
  isAddingNewPlant,
  isEditing = false,
  onEdit,
}: PlantFormProps) => {
  const { user } = useContext(AuthContext);

  const [customizations, setCustomizations] = useState<Partial<IPlant>>(
    initialPlantData || {}
  );

  const [userData, setUserData] = useState<IUserPlant>(
    initialUserPlantData || {
      userId: user?.uid || "",
      plantId: "",
      id: uuid.v4().toString(),
      custom_attributes: {},
    }
  );

  const [lastWateredDaysAgo, setLastWateredDaysAgo] = useState<number | null>(
    null
  );

  useEffect(() => {
    if (initialUserPlantData) {
      setUserData(initialUserPlantData);
    }
  }, [initialUserPlantData]);

  useEffect(() => {
    // Reset form when adding a new plant or selecting a different plant
    if (isAddingNewPlant) {
      setCustomizations({});
      setUserData({
        userId: user?.uid || "",
        plantId: "", // This will be set after the base plant is saved
        id: uuid.v4().toString(),
        custom_attributes: {},
      });
    } else if (initialPlantData) {
      setCustomizations(initialPlantData);
      setUserData(
        initialUserPlantData || {
          userId: user?.uid || "",
          plantId: initialPlantData.id || "",
          id: uuid.v4().toString(),
          custom_attributes: {},
        }
      );
    }
  }, [isAddingNewPlant, initialPlantData, initialUserPlantData, user]);

  const handlePlantAttributeChange = (
    key: keyof IPlant,
    value: IPlant[keyof IPlant]
  ) => {
    onEdit?.();
    setCustomizations((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleUserDataChange = (
    key: keyof IUserPlant,
    value: IUserPlant[keyof IUserPlant]
  ) => {
    onEdit?.();
    setUserData((prev) => ({
      ...prev,
      [key]: value,
      custom_attributes: {
        ...prev.custom_attributes,
        [key]: value, // Ensure changes are reflected in custom_attributes
      },
    }));
  };

  const handleSave = async () => {
    const finalPlantData = {
      ...customizations,
      // Only generate a new ID if adding a new plant and it doesn't have one
      id:
        isAddingNewPlant && !customizations.id
          ? uuid.v4().toString()
          : customizations.id,
    } as IPlant;

    const finalUserData = {
      ...userData,
      userId: user?.uid || "",
      plantId: finalPlantData.id,
      id: userData.id || uuid.v4().toString(),
      // Editing leaves the watering dates alone (see plantChanges).
      ...(!isEditing &&
        firstWateringDates(
          lastWateredDaysAgo,
          getWateringFrequencyInDays(
            userData.custom_watering_schedule,
            finalPlantData.watering_frequency,
            finalPlantData.scientific_name
          )
        )),
    } as IUserPlant;

    await onSave(finalUserData, finalPlantData);
  };

  const styles = useCustomizationStyles();

  return (
    <View>
      <ThemedView style={styles.content}>
        <ThemedText style={styles.title}>
          {isEditing
            ? "Edit plant"
            : isAddingNewPlant
              ? "Add New Plant"
              : "Customize Plant"}
        </ThemedText>
        {/* The species is shared with everyone, so it can't be edited here. */}
        {!isEditing && (
          <GeneralInfoSection
            attributes={customizations as IPlant}
            onAttributeChange={handlePlantAttributeChange}
          />
        )}
        {displayUserPlantData && (
          <UserDataSection
            userData={userData}
            onUserDataChange={handleUserDataChange}
            suggestedDays={getWateringFrequencyInDays(
              null,
              customizations.watering_frequency,
              customizations.scientific_name
            )}
            isEditing={isEditing}
            lastWateredDaysAgo={lastWateredDaysAgo}
            onLastWateredChange={
              isEditing
                ? undefined
                : (daysAgo) => {
                    onEdit?.();
                    setLastWateredDaysAgo(daysAgo);
                  }
            }
          />
        )}
        <View style={styles.buttonContainer}>
          <ThemedButton
            title="Save"
            onPress={handleSave}
            additionalStyle={styles.button}
            variant="accept"
          />
        </View>
      </ThemedView>
    </View>
  );
};

export default PlantForm;
