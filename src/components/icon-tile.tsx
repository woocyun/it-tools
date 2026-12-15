import { SymbolView, type SFSymbol } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

type IconTileProps = {
  icon: SFSymbol;
  /** `accent` for tools, `neutral` for categories. */
  tone?: 'accent' | 'neutral';
};

/** A small rounded square with a symbol, shown at the start of a list row. */
export function IconTile({ icon, tone = 'accent' }: IconTileProps) {
  const colors = useTheme();
  const fill = tone === 'accent' ? colors.accentFill : colors.neutralFill;
  return (
    <View style={[styles.tile, { backgroundColor: fill }]}>
      <SymbolView name={icon} size={17} tintColor={colors.onFill} weight="medium" />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
