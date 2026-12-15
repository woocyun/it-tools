import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { useFavorites } from '@/favorites/favorites';
import { useTheme } from '@/theme';

/** Star in a tool's header that adds it to or removes it from favorites. */
export function FavoriteButton({ toolId }: { toolId: string }) {
  const colors = useTheme();
  const favorites = useFavorites();
  const favorite = favorites.isFavorite(toolId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
      hitSlop={8}
      onPress={() => favorites.toggle(toolId)}
      style={styles.button}>
      <SymbolView
        name={favorite ? 'star.fill' : 'star'}
        size={20}
        tintColor={colors.accent}
        weight="medium"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
