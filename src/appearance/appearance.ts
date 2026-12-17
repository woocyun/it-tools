import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { settleWithin } from './settle-within';
import { colorSchemeOverride, parseStoredAppearance, type AppearanceChoice } from './stored';

const STORAGE_KEY = 'appearance.v1';

/** The longest launch waits for the saved choice before going on with the system appearance. */
const RESTORE_LIMIT_MS = 1000;

let current: AppearanceChoice = 'system';
let chosen = false;
const listeners = new Set<() => void>();

/**
 * Sets the app's appearance. React Native's `Appearance` override changes every window of
 * the app, native views included, and feeds `useColorScheme`, which all colors come from.
 */
function apply(choice: AppearanceChoice) {
  current = choice;
  Appearance.setColorScheme(colorSchemeOverride(choice));
  for (const listener of listeners) listener();
}

/**
 * Applies the saved choice. Resolves once it is applied, or nothing could be read, or after
 * a short limit, so a slow or failed read never holds up launch; it never rejects.
 */
export function restoreAppearance(): Promise<void> {
  const read = AsyncStorage.getItem(STORAGE_KEY).then(
    (stored) => {
      const saved = parseStoredAppearance(stored);
      // A choice made while the saved one was still loading wins. System needs no override.
      if (!chosen && saved !== 'system') apply(saved);
    },
    () => {
      // Nothing could be read, so the app follows the system.
    },
  );
  return settleWithin(read, RESTORE_LIMIT_MS);
}

/** Changes the app's appearance at once and saves the choice on the device. */
export function chooseAppearance(choice: AppearanceChoice) {
  chosen = true;
  apply(choice);
  AsyncStorage.setItem(STORAGE_KEY, choice).catch(() => {
    // The appearance still changes for this session if the write fails.
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The chosen appearance: system, light or dark. */
export function useAppearanceChoice(): AppearanceChoice {
  return useSyncExternalStore(subscribe, () => current);
}
