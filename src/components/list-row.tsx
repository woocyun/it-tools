import { useRouter, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconTile } from '@/components/icon-tile';
import { useTheme } from '@/theme';

type ListRowProps = {
  title: string;
  subtitle?: string;
  icon?: SFSymbol;
  iconTone?: 'accent' | 'neutral';
  /** Destination. The row shows a chevron and navigates when pressed. */
  href?: Href;
  /** Content at the end of a row that does not navigate, such as a value. */
  trailing?: ReactNode;
};

/** One row of a `Section`: optional icon tile, title, optional subtitle. */
export function ListRow({ title, subtitle, icon, iconTone, href, trailing }: ListRowProps) {
  const colors = useTheme();
  const router = useRouter();
  const content = (
    <>
      {icon ? <IconTile icon={icon} tone={iconTone} /> : null}
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      {trailing}
      {href ? <SymbolView name="chevron.right" size={13} tintColor={colors.chevron} weight="semibold" /> : null}
    </>
  );

  if (!href) {
    return <View style={styles.row}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  text: {
    flex: 1,
    gap: 1,
  },
  title: {
    fontSize: 16,
  },
  subtitle: {
    fontSize: 12,
  },
});
