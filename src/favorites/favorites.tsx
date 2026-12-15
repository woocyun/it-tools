import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { parseStoredFavorites } from './stored';

const STORAGE_KEY = 'favorites.v1';

type Favorites = {
  /** Tool ids, in the order they were added. */
  ids: readonly string[];
  isFavorite: (id: string) => boolean;
  toggle: (id: string) => void;
};

const FavoritesContext = createContext<Favorites | null>(null);

/** Keeps the user's favorite tools on the device. Nothing leaves it. */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<readonly string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then(parseStoredFavorites, () => [])
      .then((saved) => {
        if (cancelled) return;
        // Keep anything toggled while the saved list was still loading.
        setIds((current) => [...new Set([...saved, ...current])]);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(ids)).catch(() => {
      // Favorites still work for this session if the write fails.
    });
  }, [ids, loaded]);

  const value: Favorites = {
    ids,
    isFavorite: (id) => ids.includes(id),
    toggle: (id) =>
      setIds((current) =>
        current.includes(id) ? current.filter((other) => other !== id) : [...current, id],
      ),
  };

  return <FavoritesContext value={value}>{children}</FavoritesContext>;
}

export function useFavorites(): Favorites {
  const favorites = use(FavoritesContext);
  if (!favorites) throw new Error('useFavorites must be used inside FavoritesProvider');
  return favorites;
}
