import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { AccessibilityInfo, Alert } from "react-native";

import UndoBar from "@/components/watering/UndoBar";
import { ProviderProps } from "@/constants/genericTypes";
import { AuthContext } from "@/context/auth/AuthProvider";
import { useHousehold } from "@/context/household/HouseholdProvider";
import {
  commitPlantWrites,
  PlantWrite,
  undoPlantWrites,
} from "@/helpers/firebase/plantWrites";
import { registerWithExplanation } from "@/helpers/notifications/registerWithExplanation";
import { recordHandledError } from "@/services/CrashReporting";
import ErrorService from "@/services/ErrorService";

/** How long Undo is offered. With a screen reader on, until it's closed. */
export const UNDO_MS = 8000;
/** A second tap on the same plant this soon is taken as an accident. */
export const DOUBLE_TAP_MS = 1500;
/**
 * So is one anywhere: a watered card leaves Home at once, and the next card's
 * button moves under the finger.
 */
export const ANY_TAP_MS = 500;

export type SyncState = "saving" | "synced" | "waiting";

export interface UndoableAction {
  kind: "watered" | "snoozed";
  label: string;
  writes: PlantWrite[];
}

export interface UndoEntry extends UndoableAction {
  id: number;
  sync: SyncState;
  /** Stops the save from retrying or reporting, once it's being undone. */
  cancelSave: () => void;
}

export interface UndoContextType {
  /**
   * Saves the action and offers to undo it. Replaces the one before. Returns
   * false, having done nothing, for an accidental second tap.
   */
  perform: (action: UndoableAction) => boolean;
}

export const UndoContext = createContext<UndoContextType>({
  perform: () => false,
});

export const useUndo = () => useContext(UndoContext);

const listNames = (writes: PlantWrite[]) =>
  writes.map(({ plantName }) => plantName).join(", ");

/**
 * Saves waterings and snoozes, and shows the bar that can undo the latest one.
 * It sits above navigation because a card leaves Home once its plant is
 * watered, and the bar has to outlive it.
 */
export function UndoProvider({ children }: ProviderProps) {
  const { user } = useContext(AuthContext);
  const { household } = useHousehold();
  const uid = user?.uid;
  const householdId = household?.id;

  const [entry, setEntry] = useState<UndoEntry | null>(null);
  const [screenReader, setScreenReader] = useState(false);
  const nextId = useRef(1);
  // Refs, because state would only stop a second tap after a render.
  const lastTap = useRef<{ at: number; plantIds: string[] }>(null);
  const undoingId = useRef<number>(null);
  // Who and where the app is now, for answers that arrive after a change.
  const session = `${uid}/${householdId}`;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  // Someone else signed in, or the household changed: nothing to undo here.
  useEffect(() => setEntry(null), [uid, householdId]);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (mounted) setScreenReader(enabled);
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setScreenReader
    );
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  const updateEntry = useCallback(
    (id: number, change: (current: UndoEntry) => UndoEntry | null) =>
      setEntry((current) => (current?.id === id ? change(current) : current)),
    []
  );

  const perform = useCallback(
    (action: UndoableAction) => {
      if (!householdId || action.writes.length === 0) return false;
      const plantIds = action.writes.map(({ plantId }) => plantId);
      const now = Date.now();
      if (lastTap.current) {
        const since = now - lastTap.current.at;
        const samePlant = lastTap.current.plantIds.some((id) =>
          plantIds.includes(id)
        );
        if (since < (samePlant ? DOUBLE_TAP_MS : ANY_TAP_MS)) return false;
      }
      lastTap.current = { at: now, plantIds };

      const id = nextId.current++;
      const cancelSave = commitPlantWrites(householdId, action.writes, {
        onWaiting: () => updateEntry(id, (e) => ({ ...e, sync: "waiting" })),
        onSettled: (failed, error) => {
          updateEntry(id, (e) => {
            const saved = e.writes.filter((write) => !failed.includes(write));
            return saved.length > 0
              ? { ...e, writes: saved, sync: "synced" }
              : null;
          });
          if (failed.length === 0 || sessionRef.current !== session) return;
          ErrorService.handleError(
            error ?? "Some plants couldn't be saved",
            action.kind === "snoozed" ? "Snooze Plant" : "Log Watering",
            {
              userMessage: `These weren't saved: ${listNames(failed)}. Please try again.`,
            }
          );
        },
      });
      setEntry({ ...action, id, sync: "saving", cancelSave });
      AccessibilityInfo.announceForAccessibility(action.label);
      return true;
    },
    [householdId, session, updateEntry]
  );

  // Reminders matter once someone waters a plant, and for a housemate who never
  // adds one this is the only time they're asked. It waits for the bar to
  // close, so the question doesn't cover Undo.
  const close = useCallback(() => {
    setEntry(null);
    if (!uid || entry?.kind !== "watered") return;
    registerWithExplanation(uid).catch((error: unknown) =>
      recordHandledError(error, "Register after watering")
    );
  }, [entry?.kind, uid]);

  const undo = useCallback(async () => {
    if (!entry || !householdId || undoingId.current === entry.id) return;
    undoingId.current = entry.id;
    // Watering the same plant again is fine now, but a second tap on Undo may
    // land on whatever was behind the bar.
    lastTap.current = { at: Date.now(), plantIds: [] };
    entry.cancelSave();
    // Hidden at once; put back if it doesn't work, so they can try again.
    setEntry(null);
    AccessibilityInfo.announceForAccessibility("Undone");
    try {
      const { skipped } = await undoPlantWrites(
        householdId,
        entry.writes,
        entry.sync === "synced"
      );
      if (skipped.length > 0 && sessionRef.current === session) {
        Alert.alert(
          "Not everything was undone",
          `Someone has changed these since: ${listNames(skipped)}.`
        );
      }
    } catch (error) {
      if (sessionRef.current !== session) return;
      undoingId.current = null;
      // The server has answered by now, so the next try can check with it.
      setEntry((current) => current ?? { ...entry, sync: "synced" });
      ErrorService.handleError(error, "Undo Watering", {
        userMessage: "Check your connection and try again.",
      });
    }
  }, [entry, householdId, session]);

  const entryId = entry?.id;
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (entryId == null || screenReader) return;
    const timer = setTimeout(() => closeRef.current(), UNDO_MS);
    return () => clearTimeout(timer);
  }, [entryId, screenReader]);

  const value = useMemo(() => ({ perform }), [perform]);

  return (
    <UndoContext.Provider value={value}>
      {children}
      {entry && (
        <UndoBar
          icon={entry.kind === "snoozed" ? "time" : "water"}
          label={entry.label}
          waiting={entry.sync === "waiting"}
          onUndo={undo}
          onClose={close}
        />
      )}
    </UndoContext.Provider>
  );
}
