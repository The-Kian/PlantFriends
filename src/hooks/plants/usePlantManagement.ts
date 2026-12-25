import { useState, useContext } from "react";
import { useDispatch } from "react-redux";

import uuid from "react-native-uuid";

import { IPlant, IUserPlant } from "@/constants/IPlant";
import { AuthContext } from "@/context/auth/AuthProvider";
import { useHousehold } from "@/context/household/HouseholdProvider";
import getUserPlantData from "@/helpers/firebase/getUserPlantData";
import { PlantChanges } from "@/helpers/plants/plantEdits";
import usePlantCustomizations from "@/hooks/plants/usePlantCustomizations";
import usePlantPersistence from "@/hooks/plants/usePlantPersistence";
import ErrorService from "@/services/ErrorService";
import { registerForPush } from "@/services/PushRegistration";
import { addPlant, deletePlant, upsertPlant } from "@/store/userPlantsSlice";

export const usePlantManagement = () => {
  const { user } = useContext(AuthContext);
  const { household } = useHousehold();
  const dispatch = useDispatch();

  // Selection / fetched user plant
  const [selectedPlant, setSelectedPlant] = useState<IPlant | null>(null);
  const [userPlant, setUserPlant] = useState<IUserPlant | null>(null);

  const { customizations, handlePlantAttributeChange } =
    usePlantCustomizations();

  const { persistSavePlant, persistDeletePlant, persistUpdatePlant } =
    usePlantPersistence(user, household);

  const handleSelectPlant = async (plant: IPlant) => {
    setSelectedPlant(plant);
    if (user && household) {
      const userPlantData = await getUserPlantData(
        household.id,
        user.uid,
        plant.id
      );
      setUserPlant(userPlantData || null);
    }
  };

  const handleUserDataChange = <K extends keyof IUserPlant>(
    field: K,
    value: IUserPlant[K]
  ) => {
    setUserPlant((prevUserData) => {
      const updatedUserData = prevUserData || {
        id: uuid.v4().toString(), // Initialize if null
        userId: user?.uid || "",
        plantId: selectedPlant?.id || "",
        custom_attributes: {},
      };

      return {
        ...updatedUserData,
        [field]: value,
      };
    });
  };

  const handleSavePlant = async (
    updatedUserPlant: IUserPlant,
    plant: IPlant
  ) => {
    try {
      const savedPlant = await persistSavePlant(updatedUserPlant, plant);
      if (savedPlant) {
        dispatch(addPlant(savedPlant));
        setUserPlant(savedPlant);
        setSelectedPlant(null);
        // Adding a plant is when reminders start to matter, so ask for
        // notification permission here (only the first time) rather than on
        // launch. The server sends the reminders to this device.
        if (user) await registerForPush(user.uid, { prompt: true });
        return true;
      }
      return false;
    } catch (error) {
      ErrorService.handleError(error, "Save Plant");
      return false;
    }
  };

  const handleDeletePlant = async (plant: IUserPlant) => {
    try {
      // Optimistic removal for immediate UI response
      dispatch(deletePlant(plant.id));

      // Properly await backend removal with error handling and rollback
      const removed = await persistDeletePlant(plant.id);

      if (!removed) {
        // Rollback the optimistic update if Firebase delete failed
        dispatch(upsertPlant(plant));
        ErrorService.handleError(
          "Failed to remove plant from firebase",
          "Delete Plant"
        );
        return false;
      }

      return true;
    } catch (error) {
      // Rollback the optimistic update on error
      dispatch(upsertPlant(plant));
      ErrorService.handleError(error, "Delete Plant");
      return false;
    }
  };

  const handleUpdatePlant = async (
    plant: IUserPlant,
    changes: PlantChanges
  ) => {
    try {
      const updated = await persistUpdatePlant(plant, changes);
      if (!updated) {
        ErrorService.handleError(
          "Failed to update plant in firebase",
          "Update Plant"
        );
        return false;
      }

      // The household's live listener updates the list. Dispatching this copy
      // could put back a due date that a housemate's watering just moved.
      setUserPlant(updated);
      return true;
    } catch (error) {
      ErrorService.handleError(error, "Update Plant");
      return false;
    }
  };

  return {
    selectedPlant,
    userPlant,
    customizations,
    handleSelectPlant,
    handlePlantAttributeChange,
    handleUserDataChange,
    handleSavePlant,
    handleDeletePlant,
    handleUpdatePlant,
  };
};
