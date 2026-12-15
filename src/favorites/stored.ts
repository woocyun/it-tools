/** Reads saved favorites. Anything that is not a list of strings counts as none. */
export function parseStoredFavorites(stored: string | null): string[] {
  if (!stored) return [];
  try {
    const value: unknown = JSON.parse(stored);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((item): item is string => typeof item === 'string'))];
  } catch {
    return [];
  }
}
