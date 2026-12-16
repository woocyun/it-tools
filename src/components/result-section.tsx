import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';

import { preview } from '@/json/preview';
import { useTheme } from '@/theme';

import { CHARACTERS_PER_ROW, collapse } from './collapse';
import { Section } from './section';
import { ValueRow } from './value-row';

type ResultSectionProps = {
  title?: string;
  /** The whole result. Only the start of a long one is shown until it is expanded. */
  value: string;
  /** Explanatory text under the result. */
  footer?: string | null;
  copied: boolean;
  /** Has to copy the whole value, which can be longer than what is shown. */
  onCopy: () => void;
};

/**
 * A text result that can be many screens long. It starts collapsed, so that the options under it stay within reach,
 * and has a row that shows more of it.
 */
export function ResultSection({ title, value, footer, copied, onCopy }: ResultSectionProps) {
  const colors = useTheme();
  const [expanded, setExpanded] = useState(false);
  // With larger text fewer characters fit on a row, so the collapsed result keeps about the same number of rows.
  const { fontScale } = useWindowDimensions();
  const perRow = Math.max(8, Math.floor(CHARACTERS_PER_ROW / Math.max(1, fontScale)));
  const start = useMemo(() => collapse(value, perRow), [value, perRow]);
  const most = useMemo(() => preview(value), [value]);
  const collapsible = start !== value;
  const shown = expanded ? most : start;
  const notes = [footer, shown === value ? null : 'Only the start is shown. Copying takes all of it.'].filter(Boolean);
  return (
    <Section title={title} footer={notes.join('\n\n') || undefined}>
      <ValueRow value={shown} copied={copied} onCopy={onCopy} />
      {collapsible ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(!expanded)}
          style={({ pressed }) => [styles.more, pressed && { backgroundColor: colors.separator }]}>
          <Text style={[styles.moreText, { color: colors.accent }]}>{expanded ? 'Show less' : 'Show more'}</Text>
          <SymbolView
            name={expanded ? 'chevron.up' : 'chevron.down'}
            size={13}
            tintColor={colors.accent}
            weight="semibold"
          />
        </Pressable>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  moreText: {
    fontSize: 16,
  },
});
