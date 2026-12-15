import type { SFSymbol } from 'expo-symbols';
import type { ComponentType } from 'react';

export type CategoryId =
  | 'crypto'
  | 'converter'
  | 'web'
  | 'network'
  | 'text'
  | 'math'
  | 'measurement'
  | 'development'
  | 'images'
  | 'data';

export type Category = {
  id: CategoryId;
  name: string;
  icon: SFSymbol;
};

export type Tool = {
  /**
   * Stable, URL-safe identifier. It appears in routes and in saved favorites,
   * so changing it after release drops the tool from users' favorites.
   */
  id: string;
  name: string;
  category: CategoryId;
  /** One line describing what the tool does, shown under its name in lists. */
  summary: string;
  /** Extra words that should find this tool in search. Lowercase. */
  keywords: readonly string[];
  icon: SFSymbol;
  /** The tool's screen body. The header and favorite button are added around it. */
  Screen: ComponentType;
};
