import type { TextInputProps } from 'react-native';

/**
 * Props for a `TextInput` whose text must reach the tool exactly as typed.
 *
 * Turning off auto-correction does not stop iOS from curling typed quotes and joining `--` into a dash, and React
 * Native has no prop for that. The email keyboard does stop it. Unlike `ascii-capable`, it keeps the emoji key and the
 * keyboards for other scripts.
 */
export const literalTextInput = {
  autoCapitalize: 'none',
  autoCorrect: false,
  spellCheck: false,
  keyboardType: 'email-address',
} as const satisfies TextInputProps;
