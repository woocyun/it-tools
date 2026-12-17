/** The app's appearance: following the system, or always light or always dark. */
export type AppearanceChoice = 'system' | 'light' | 'dark';

/** Reads the saved choice. Anything unknown counts as the default, system. */
export function parseStoredAppearance(stored: string | null): AppearanceChoice {
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/**
 * The value for `Appearance.setColorScheme`: `'unspecified'` removes the app's override,
 * so the app follows the system again.
 */
export function colorSchemeOverride(choice: AppearanceChoice): 'light' | 'dark' | 'unspecified' {
  return choice === 'system' ? 'unspecified' : choice;
}
