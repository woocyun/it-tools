import { SymbolView } from 'expo-symbols';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme, type ThemeColors } from '@/theme';
import { useDiffColors, type DiffColors } from '@/theme/diff-colors';

import { rows as diffRows, type Cell, type Layout, type Row } from './rows';
import {
  diffText,
  isIdentical,
  lineChanges,
  lineCount,
  unifiedDiff,
  type DiffOptions,
  type Granularity,
  type Segment,
  type TextDiff,
} from './text-diff';

const LAYOUTS = [
  { value: 'unified', label: 'Unified' },
  { value: 'split', label: 'Side by side' },
] as const;

const GRANULARITIES = [
  { value: 'words', label: 'Words' },
  { value: 'characters', label: 'Characters' },
] as const;

/** Rows drawn at first, and added by each "Show more", so a long diff does not stall the screen. */
const ROW_PAGE = 400;

/** Changes within a line are not marked past this many characters, which would take too long. */
const MAX_HIGHLIGHT = 3000;

const FONT_SIZE = 12;
const DIGIT_WIDTH = 7.5;

type Shared = {
  layout: Layout;
  colors: ThemeColors;
  diffColors: DiffColors;
  granularity: Granularity;
  options: DiffOptions;
  /** Width of a line number column. */
  numberWidth: number;
};

export function TextDiffScreen() {
  const colors = useTheme();
  const diffColors = useDiffColors();
  const [original, setOriginal] = useState('');
  const [changed, setChanged] = useState('');
  const [layout, setLayout] = useState<Layout>('unified');
  const [granularity, setGranularity] = useState<Granularity>('words');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const { copiedKey, copy } = useCopy();

  // Typing into a long text does not wait for each keystroke to be compared.
  const deferredOriginal = useDeferredValue(original);
  const deferredChanged = useDeferredValue(changed);
  const options = useMemo(() => ({ ignoreWhitespace, ignoreCase }), [ignoreWhitespace, ignoreCase]);
  const result = useMemo(
    () => diffText(deferredOriginal, deferredChanged, options),
    [deferredOriginal, deferredChanged, options],
  );

  // Expanded folds and the number of rows shown belong to one result, and reset with a new one.
  const [expanded, setExpanded] = useState<{ result: TextDiff | null; ids: ReadonlySet<number> }>({
    result: null,
    ids: new Set(),
  });
  const [limit, setLimit] = useState<{ result: TextDiff | null; count: number }>({ result: null, count: ROW_PAGE });
  const expandedIds = useMemo(
    () => (expanded.result === result ? expanded.ids : new Set<number>()),
    [expanded, result],
  );
  const shownCount = limit.result === result ? limit.count : ROW_PAGE;
  const allRows = useMemo(() => diffRows(result, layout, expandedIds), [result, layout, expandedIds]);
  const shownRows = allRows.slice(0, shownCount);

  const empty = original === '' && changed === '';
  const identical = isIdentical(result);
  const lineTotal = Math.max(result.original.lines.length, result.changed.lines.length);
  const numberWidth = String(lineTotal).length * DIGIT_WIDTH + 10;
  // Stable between renders, so rows that did not change are not drawn again.
  const shared = useMemo<Shared>(
    () => ({ layout, colors, diffColors, granularity, options, numberWidth }),
    [layout, colors, diffColors, granularity, options, numberWidth],
  );
  const expand = useCallback(
    (id: number) => setExpanded({ result, ids: new Set([...expandedIds, id]) }),
    [result, expandedIds],
  );

  return (
    <Screen>
      <Section title="Original">
        <TextInput
          accessibilityLabel="Original text"
          value={original}
          onChangeText={setOriginal}
          placeholder="Type or paste the original text"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section title="Changed">
        <TextInput
          accessibilityLabel="Changed text"
          value={changed}
          onChangeText={setChanged}
          placeholder="Type or paste the changed text"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section
        title="Options"
        footer="Windows and Unix line endings count as the same. Ignoring whitespace treats any run of spaces and tabs as one space, and ignores them at the start and end of a line.">
        <OptionRow label="View">
          <SegmentedControl label="View" options={LAYOUTS} value={layout} onChange={setLayout} />
        </OptionRow>
        <OptionRow label="Highlight">
          <SegmentedControl label="Highlight" options={GRANULARITIES} value={granularity} onChange={setGranularity} />
        </OptionRow>
        <SwitchRow label="Ignore whitespace" value={ignoreWhitespace} onChange={setIgnoreWhitespace} />
        <SwitchRow label="Ignore case" value={ignoreCase} onChange={setIgnoreCase} />
      </Section>

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button
          variant="secondary"
          title="Clear"
          disabled={empty}
          onPress={() => {
            setOriginal('');
            setChanged('');
          }}
        />
        <Button
          title={copiedKey === 'diff' ? 'Copied' : 'Copy diff'}
          disabled={identical}
          onPress={() => copy('diff', unifiedDiff(result))}
        />
      </View>

      {empty ? null : identical ? (
        <Section title="Difference">
          <Text style={[styles.message, { color: colors.text }]}>{sameMessage(original, changed, options)}</Text>
        </Section>
      ) : (
        <Section
          title="Difference"
          footer="Copy diff copies the changes in the unified format of diff -u and git diff, with three lines of context.">
          <Summary result={result} colors={colors} diffColors={diffColors} />
          <View>
            {shownRows.map((row, index) => (
              <DiffRow key={rowKey(row, index)} row={row} shared={shared} onExpand={expand} />
            ))}
          </View>
          {allRows.length > shownRows.length ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setLimit({ result, count: shownCount + ROW_PAGE })}
              style={({ pressed }) => [styles.more, pressed && { backgroundColor: colors.separator }]}>
              <Text style={[styles.moreText, { color: colors.accent }]}>
                Show more
              </Text>
            </Pressable>
          ) : null}
        </Section>
      )}
    </Screen>
  );
}

function sameMessage(original: string, changed: string, options: DiffOptions): string {
  if (original === changed) return 'The texts are the same.';
  const ignored = ['line endings'];
  if (options.ignoreWhitespace) ignored.push('whitespace');
  if (options.ignoreCase) ignored.push('case');
  const list = ignored.length === 1 ? ignored[0] : `${ignored.slice(0, -1).join(', ')} and ${ignored.at(-1)}`;
  return `The texts are the same when ${list} are ignored.`;
}

function rowKey(row: Row, index: number): string {
  if (row.kind === 'fold') return `fold-${row.id}`;
  return `${row.kind}-${index}`;
}

function Summary({ result, colors, diffColors }: { result: TextDiff; colors: ThemeColors; diffColors: DiffColors }) {
  return (
    <View style={styles.summary} accessible accessibilityLabel={summaryLabel(result)}>
      <Text style={[styles.summaryItem, { color: diffColors.addedSign }]}>{`+${result.added} added`}</Text>
      <Text style={[styles.summaryItem, { color: diffColors.removedSign }]}>{`−${result.removed} removed`}</Text>
      <Text style={[styles.summaryItem, { color: colors.textSecondary }]}>{`${result.unchanged} unchanged`}</Text>
    </View>
  );
}

function summaryLabel(result: TextDiff): string {
  return `${lineCount(result.added)} added, ${lineCount(result.removed)} removed, ${lineCount(result.unchanged)} unchanged`;
}

const DiffRow = memo(function DiffRow({
  row,
  shared,
  onExpand,
}: {
  row: Row;
  shared: Shared;
  onExpand: (id: number) => void;
}) {
  const { colors, diffColors, numberWidth } = shared;
  switch (row.kind) {
    case 'fold':
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Shows the hidden lines"
          onPress={() => onExpand(row.id)}
          style={({ pressed }) => [
            styles.fold,
            { backgroundColor: pressed ? colors.separator : colors.control },
          ]}>
          <SymbolView name="arrow.up.and.down" size={13} tintColor={colors.accent} weight="medium" />
          <Text style={[styles.foldText, { color: colors.accent }]}>
            {`Show ${lineCount(row.count)} unchanged`}
          </Text>
        </Pressable>
      );
    case 'equal':
      if (shared.layout === 'split') {
        return (
          <View style={styles.splitRow}>
            <SplitHalf cell={row.left} side="left" shared={shared} plain />
            <SplitHalf cell={row.right} side="right" shared={shared} plain />
          </View>
        );
      }
      return (
        <View style={styles.row}>
          <LineNumber value={row.left.number} width={numberWidth} colors={colors} />
          <LineNumber value={row.right.number} width={numberWidth} colors={colors} />
          <Text style={[styles.sign, { color: colors.textSecondary }]}> </Text>
          <LineText cell={row.right} side="right" shared={shared} plain />
        </View>
      );
    case 'delete':
      return (
        <View
          style={[styles.row, { backgroundColor: diffColors.removedLine }]}
          accessible
          accessibilityLabel={`Removed, line ${row.left.number}: ${row.left.text}`}>
          <LineNumber value={row.left.number} width={numberWidth} colors={colors} />
          <LineNumber width={numberWidth} colors={colors} />
          <Text style={[styles.sign, { color: diffColors.removedSign }]}>-</Text>
          <LineText cell={row.left} side="left" shared={shared} />
        </View>
      );
    case 'insert':
      return (
        <View
          style={[styles.row, { backgroundColor: diffColors.addedLine }]}
          accessible
          accessibilityLabel={`Added, line ${row.right.number}: ${row.right.text}`}>
          <LineNumber width={numberWidth} colors={colors} />
          <LineNumber value={row.right.number} width={numberWidth} colors={colors} />
          <Text style={[styles.sign, { color: diffColors.addedSign }]}>+</Text>
          <LineText cell={row.right} side="right" shared={shared} />
        </View>
      );
    case 'change':
      return (
        <View style={styles.splitRow}>
          <SplitHalf cell={row.left} side="left" shared={shared} />
          <SplitHalf cell={row.right} side="right" shared={shared} />
        </View>
      );
  }
});

function SplitHalf({
  cell,
  side,
  shared,
  plain,
}: {
  cell?: Cell;
  side: 'left' | 'right';
  shared: Shared;
  /** An unchanged line. */
  plain?: boolean;
}) {
  const { colors, diffColors, numberWidth } = shared;
  if (!cell) return <View style={[styles.half, { backgroundColor: diffColors.empty }]} />;
  if (plain) {
    return (
      <View style={styles.half}>
        <LineNumber value={cell.number} width={numberWidth} colors={colors} />
        <LineText cell={cell} side={side} shared={shared} plain />
      </View>
    );
  }
  const removed = side === 'left';
  return (
    <View
      style={[styles.half, { backgroundColor: removed ? diffColors.removedLine : diffColors.addedLine }]}
      accessible
      accessibilityLabel={`${removed ? 'Removed' : 'Added'}, line ${cell.number}: ${cell.text}`}>
      <LineNumber value={cell.number} width={numberWidth} colors={colors} />
      <LineText cell={cell} side={side} shared={shared} />
    </View>
  );
}

function LineNumber({ value, width, colors }: { value?: number; width: number; colors: ThemeColors }) {
  return (
    <Text style={[styles.number, { width, color: colors.textSecondary }]} numberOfLines={1}>
      {value ?? ''}
    </Text>
  );
}

function LineText({
  cell,
  side,
  shared,
  plain,
}: {
  cell: Cell;
  side: 'left' | 'right';
  shared: Shared;
  plain?: boolean;
}) {
  const { colors, diffColors, granularity, options } = shared;
  const segments = useMemo<Segment[] | null>(() => {
    if (plain || cell.partner === undefined) return null;
    if (cell.text.length + cell.partner.length > MAX_HIGHLIGHT) return null;
    const [left, right] =
      side === 'left'
        ? lineChanges(cell.text, cell.partner, granularity, options)
        : lineChanges(cell.partner, cell.text, granularity, options);
    return side === 'left' ? left : right;
  }, [plain, cell.text, cell.partner, side, granularity, options]);
  const word = side === 'left' ? diffColors.removedWord : diffColors.addedWord;

  return (
    <View style={styles.textColumn}>
      <Text selectable style={[styles.code, { color: colors.text }]}>
        {segments
          ? segments.map((segment, index) =>
              segment.changed ? (
                <Text key={index} style={{ backgroundColor: word }}>
                  {segment.text}
                </Text>
              ) : (
                segment.text
              ),
            )
          : cell.text}
      </Text>
      {cell.noNewline ? (
        <Text style={[styles.noNewline, { color: colors.textSecondary }]}>No newline at end of file</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 104,
    maxHeight: 200,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  message: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
  },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  summaryItem: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  row: {
    flexDirection: 'row',
    paddingVertical: 1,
  },
  splitRow: {
    flexDirection: 'row',
    gap: StyleSheet.hairlineWidth,
  },
  half: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 1,
  },
  number: {
    fontFamily: monoFont,
    fontSize: FONT_SIZE,
    lineHeight: 17,
    paddingRight: 6,
    textAlign: 'right',
  },
  sign: {
    width: 14,
    fontFamily: monoFont,
    fontSize: FONT_SIZE,
    lineHeight: 17,
    fontWeight: '700',
  },
  textColumn: {
    flex: 1,
    paddingRight: 8,
  },
  code: {
    fontFamily: monoFont,
    fontSize: FONT_SIZE,
    lineHeight: 17,
  },
  noNewline: {
    fontSize: 11,
    lineHeight: 15,
    fontStyle: 'italic',
  },
  fold: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 14,
  },
  foldText: {
    fontSize: 14,
    fontWeight: '600',
  },
  more: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
