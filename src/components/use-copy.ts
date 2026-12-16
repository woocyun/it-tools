import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Tells VoiceOver that something was copied. iOS ignores `accessibilityLiveRegion`. */
export function announceCopied(what?: string) {
  AccessibilityInfo.announceForAccessibility(what ? `Copied ${what}` : 'Copied');
}

/**
 * Copies text or an image to the clipboard and remembers, for a moment, which item was
 * copied so the UI can confirm it.
 *
 * `copiedKey` is the `key` passed to the latest `copy` or `copyImage` call, or `null` once the
 * confirmation has timed out. Each copy is announced to VoiceOver once, as "Copied".
 */
export function useCopy(confirmForMs = 1500) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function confirm(key: string) {
    announceCopied();
    setCopiedKey(key);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiedKey(null), confirmForMs);
  }

  async function copy(key: string, text: string) {
    await Clipboard.setStringAsync(text);
    confirm(key);
  }

  /** Copies an image, given as the Base64 of a PNG or JPEG file. */
  async function copyImage(key: string, base64: string) {
    await Clipboard.setImageAsync(base64);
    confirm(key);
  }

  return { copiedKey, copy, copyImage };
}
