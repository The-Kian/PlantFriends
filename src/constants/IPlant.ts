/**
 * Interface representing general plant information.
 */
export interface IPlant {
  id: string;
  /** Common name of the plant species */
  name?: string;
  /** URL-friendly name */
  slug?: string;
  /** Scientific names of the plant species */
  scientific_name?: string[];
  /** Other common names */
  common_names?: string[];
  /** Description of the plant */
  description?: string;
  /** Sunlight requirements */
  sun_requirements?: string;
  /** General watering frequency in days */
  watering_frequency?: number;
  /** Fertilizer needs */
  fertilizer_needs?: string;
  /** Minimum temperature tolerance */
  temperature_minimum?: number;
  /** Maximum temperature tolerance */
  temperature_maximum?: number;
  /** Humidity requirements */
  humidity_requirements?: string;
  /** Growth rate */
  growth_rate?: string;
  /** Pruning needs */
  pruning_needs?: string;
  /** Susceptibility to pests */
  pest_susceptibility?: string[];
  /** Toxicity information */
  toxicity?: string;
  /** Image URLs or local paths */
  images?: string[];
  /** Growing season */
  growing_season?: string;
  /** Mature size */
  mature_size?: string;
  /** Contributor's identifier (e.g., 'admin' or user ID) */
  contributedBy?: string;
  /** Verification status */
  isVerified?: boolean;
}

/**
 * Interface representing a user's specific plant instance.
 * Contains customization and tracking information for a user's plant.
 */
export interface IUserPlant {
  /** @string Unique identifier for the user plant instance */
  id: string;
  /** Identifier for the user who owns the plant */
  userId: string;
  /** Identifier for the plant species (references IPlant.id) */
  plantId: string;
  /** Overrides for plant properties */
  custom_attributes?: Partial<IPlant>;
  /** Custom name given by the user */
  custom_name?: string;
  /** Timestamp (ms) when the plant was added */
  date_added?: number;
  /** Last watered timestamp (ms since epoch) */
  last_watered_date?: number | null;
  /** Next scheduled watering timestamp (ms since epoch) */
  next_watering_date?: number | null;
  /** Whether reminders are enabled */
  reminders_enabled?: boolean;
  /** Custom watering schedule in days; 0 means as needed (no reminders) */
  custom_watering_schedule?: number | null;
  /** Custom notes added by the user */
  custom_notes?: string;
  /** Physical location or notes on where the plant is kept */
  location?: string;
  /** Specific house location (e.g., 'Kitchen', 'Living Room') */
  houseLocation?: string;
  /** Whether the plant is marked as a favorite */
  is_favorite?: boolean;
  /** uid of the household member who added the plant */
  addedBy?: string | null;
  /** uids that get this plant's reminders and hear when someone else waters it */
  carerIds?: string[];
  /** Whether every household member looks after this plant */
  shared?: boolean;
  /** uid of whoever logged the last watering */
  last_watered_by?: string | null;
  /** Display name of whoever logged the last watering (denormalised) */
  last_watered_by_name?: string | null;
  /**
   * Set by a snooze to the same time as `next_watering_date`. If the two
   * differ, something newer has moved the due date and the snooze is over.
   */
  snoozed_until?: number | null;
  /** uid of whoever snoozed it */
  snoozed_by?: string | null;
  /**
   * When correcting the watering history last changed this plant. It tells the
   * server that the new `last_watered_date` isn't someone watering it.
   */
  watering_corrected_at?: number | null;
}

/**
 * The fields a watering, a snooze or an undo may write. Mirrors
 * `wateringKeys()` in firestore.rules: keep the two in step.
 */
export type WateringFields = Required<
  Pick<
    IUserPlant,
    | "last_watered_date"
    | "next_watering_date"
    | "last_watered_by"
    | "last_watered_by_name"
    | "snoozed_until"
    | "snoozed_by"
  >
>;

/**
 * One entry in a plant's watering history, at
 * `Households/{id}/Plants/{plantId}/Waterings/{at}`. See functions/waterings.js.
 */
export interface IWatering {
  /** `at` as text, so a watering can't be filed twice. */
  id: string;
  /** When it was watered (ms since epoch) */
  at: number;
  /** uid of whoever watered it, or null if that isn't known any more */
  by: string | null;
}

/** Per-user notification switches, stored on `Users/{uid}.notificationPrefs`. */
export interface INotificationPrefs {
  /** "Time to water the Monstera" and the next-day nudge. On unless switched off. */
  reminders?: boolean;
  /** "Sam watered your Monstera". On unless switched off. */
  housemateActivity?: boolean;
}

/**
 * A household: housemates who share one set of plants.
 * Stored at `Households/{id}`; plants live in its `Plants` subcollection.
 */
export interface IHousehold {
  id: string;
  name: string;
  /** uids of every member; used by the security rules */
  memberIds: string[];
  /** Display names, so the UI doesn't need to read other users' profiles */
  members: Record<string, { displayName: string }>;
  createdBy: string;
  /** IANA time zone, used for quiet hours */
  timeZone?: string;
}

/**
 * A merged representation when a user plant can be enriched with base plant data.
 * Contains all user-specific fields plus optional base/species fields.
 */
export type IUserPlantMerged = IUserPlant & Partial<IPlant>;
