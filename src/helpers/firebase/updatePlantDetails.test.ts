/* eslint-disable @typescript-eslint/no-explicit-any */
import firestore from "@react-native-firebase/firestore";

import { mockUserPlant } from "@/test-utils/MockPlant";

import updatePlantDetails from "./updatePlantDetails";

const mockUpdate = (firestore as any)._mockUpdate as jest.Mock;

describe("updatePlantDetails", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("writes only what changed", async () => {
    const changes = { houseLocation: "Office" };

    const result = await updatePlantDetails("h1", mockUserPlant, changes);

    expect(mockUpdate).toHaveBeenCalledWith(changes);
    expect(result).toEqual({ ...mockUserPlant, ...changes });
  });

  it("keeps the search slug in step with the nickname", async () => {
    await updatePlantDetails("h1", mockUserPlant, { custom_name: "Monty" });
    expect(mockUpdate).toHaveBeenLastCalledWith({
      custom_name: "Monty",
      slug: "monty",
    });

    // Clearing the nickname goes back to the base name.
    await updatePlantDetails("h1", mockUserPlant, { custom_name: "" });
    expect(mockUpdate).toHaveBeenLastCalledWith({
      custom_name: "",
      slug: "custom plant",
    });
  });

  it("passes on a refused write", async () => {
    mockUpdate.mockRejectedValueOnce(new Error("permission-denied"));

    await expect(
      updatePlantDetails("h1", mockUserPlant, { custom_notes: "Hi" })
    ).rejects.toThrow("permission-denied");
  });
});
