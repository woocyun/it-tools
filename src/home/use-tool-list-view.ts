import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

import { parseStoredView, type ToolListView } from './stored';

const STORAGE_KEY = 'tool-list-view.v1';

/** The chosen view of the Tools screen, kept on the device between launches. */
export function useToolListView(): [ToolListView, (view: ToolListView) => void] {
  const [view, setView] = useState<ToolListView>('categories');
  const chosen = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(
      (stored) => {
        // A choice made while the saved one was still loading wins.
        if (!chosen.current) setView(parseStoredView(stored));
      },
      () => {
        // Nothing could be read, so the default stays.
      },
    );
  }, []);

  function choose(next: ToolListView) {
    chosen.current = true;
    setView(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      // The view still changes for this session if the write fails.
    });
  }

  return [view, choose];
}
