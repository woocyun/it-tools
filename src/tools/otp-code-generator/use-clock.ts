import { useCallback, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

/**
 * The number of whole `unitMs` intervals since the Unix epoch, updated when a
 * new interval starts and when the app comes back to the foreground. Only the
 * component that calls it re-renders, once per interval.
 */
export function useClock(unitMs: number): number {
  const subscribe = useCallback(
    (onChange: () => void) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const schedule = () => {
        // A few milliseconds late, so the new interval has surely begun.
        timer = setTimeout(
          () => {
            onChange();
            schedule();
          },
          unitMs - (Date.now() % unitMs) + 5,
        );
      };
      schedule();
      const appState = AppState.addEventListener('change', (state) => state === 'active' && onChange());
      return () => {
        clearTimeout(timer);
        appState.remove();
      };
    },
    [unitMs],
  );
  const getSnapshot = useCallback(() => Math.floor(Date.now() / unitMs), [unitMs]);
  return useSyncExternalStore(subscribe, getSnapshot);
}
