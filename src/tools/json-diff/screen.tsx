import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme, type ThemeColors } from '@/theme';
import { useDiffColors, type DiffColors } from '@/theme/diff-colors';

import {
  changesText,
  diffJson,
  formatPath,
  patchText,
  readSide,
  treeRows,
  valueText,
  type ArrayMode,
  type Change,
  type JsonDiff,
  type TreeRow,
} from './json-diff';

type Display = 'changes' | 'tree';

const ARRAY_MODES = [
  { value: 'position', label: 'By position' },
  { value: 'content', label: 'By content' },
] as const;

const VIEWS = [
  { value: 'changes', label: 'Changes' },
  { value: 'tree', label: 'Whole tree' },
] as const;

/** Items drawn at first, and added by each "Show more", so a long result does not stall the screen. */
const CHANGE_PAGE = 200;
const ROW_PAGE = 400;
/** The merged tree stops here; more than this is not worth scrolling through on a phone. */
const MAX_TREE_ROWS = 20_000;
/** Values longer than this are cut short in the list. Copying takes all of them. */
const MAX_VALUE_LENGTH = 300;
/** Deeper rows of the tree are not indented further, so they keep some width. */
const MAX_INDENT_LEVELS = 12;

const FONT_SIZE = 12;

export function JsonDiffScreen() {
  const colors = useTheme();
  const diffColors = useDiffColors();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [arrays, setArrays] = useState<ArrayMode>('position');
  const [view, setView] = useState<Display>('changes');
  const { copiedKey, copy } = useCopy();

  // Typing into a long document does not wait for each keystroke to be compared.
  const deferredFirst = useDeferredValue(first);
  const deferredSecond = useDeferredValue(second);
  const firstSide = useMemo(() => readSide(deferredFirst), [deferredFirst]);
  const secondSide = useMemo(() => readSide(deferredSecond), [deferredSecond]);
  const result = useMemo(() => {
    if (!firstSide.ok || !secondSide.ok || !firstSide.value || !secondSide.value) return null;
    return diffJson(firstSide.value, secondSide.value, arrays);
  }, [firstSide, secondSide, arrays]);
  const tree = useMemo(
    () => (result && view === 'tree' ? treeRows(result.root, MAX_TREE_ROWS) : null),
    [result, view],
  );

  // How much is shown belongs to one result and view, and resets with a new one.
  const [limit, setLimit] = useState<{ key: unknown; count: number } | null>(null);
  const shownKey = view === 'tree' ? tree : result;
  const page = view === 'tree' ? ROW_PAGE : CHANGE_PAGE;
  const shownCount = limit && limit.key === shownKey ? limit.count : page;

  const identical = result !== null && result.changes.length === 0;
  const empty = first === '' && second === '';

  return (
    <Screen>
      <Section title="First JSON" footer={firstSide.ok ? undefined : <SectionFooter danger>{firstSide.message}</SectionFooter>}>
        <TextInput
          accessibilityLabel="First JSON"
          value={first}
          onChangeText={setFirst}
          placeholder="Type or paste the original JSON"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section
        title="Second JSON"
        footer={secondSide.ok ? undefined : <SectionFooter danger>{secondSide.message}</SectionFooter>}>
        <TextInput
          accessibilityLabel="Second JSON"
          value={second}
          onChangeText={setSecond}
          placeholder="Type or paste the changed JSON"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <Section
        title="Options"
        footer={
          arrays === 'content'
            ? 'Arrays keep the longest run of items found in both, in order, so an inserted item shows as one addition.'
            : 'Array items are compared with the item at the same place in the other array.'
        }>
        <OptionRow label="Arrays">
          <SegmentedControl label="Compare arrays" options={ARRAY_MODES} value={arrays} onChange={setArrays} />
        </OptionRow>
        <OptionRow label="Show">
          <SegmentedControl label="Show" options={VIEWS} value={view} onChange={setView} />
        </OptionRow>
      </Section>

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button
          variant="secondary"
          title="Clear"
          disabled={empty}
          onPress={() => {
            setFirst('');
            setSecond('');
          }}
        />
        <Button
          title={copiedKey === 'patch' ? 'Copied' : 'Copy patch'}
          disabled={!result || identical}
          onPress={() => result && copy('patch', patchText(result.patch))}
        />
        <Button
          title={copiedKey === 'text' ? 'Copied' : 'Copy text'}
          disabled={!result || identical}
          onPress={() => result && copy('text', changesText(result.changes))}
        />
      </View>

      {!result ? null : identical ? (
        <Section title="Difference">
          <Text style={[styles.message, { color: colors.text }]}>
            {deferredFirst === deferredSecond
              ? 'The documents are the same.'
              : 'The documents hold the same data. Only their layout, key order or the way values are written differ.'}
          </Text>
        </Section>
      ) : (
        <Section
          title="Difference"
          footer={
            tree && !tree.complete
              ? `Only the first ${MAX_TREE_ROWS.toLocaleString('en-US')} lines of the tree are shown. The list of changes and the copies are complete.`
              : 'Copy patch copies a JSON Patch (RFC 6902) that turns the first document into the second. Copy text copies the list of changes.'
          }>
          <Summary result={result} colors={colors} diffColors={diffColors} />
          {tree ? (
            <View style={styles.tree}>
              {tree.rows.slice(0, shownCount).map((row, index) => (
                <TreeLine key={index} row={row} colors={colors} diffColors={diffColors} />
              ))}
            </View>
          ) : (
            result.changes
              .slice(0, shownCount)
              .map((change, index) => (
                <ChangeItem key={index} change={change} colors={colors} diffColors={diffColors} />
              ))
          )}
          {(tree ? tree.rows.length : result.changes.length) > shownCount ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setLimit({ key: shownKey, count: shownCount + page })}
              style={({ pressed }) => [styles.more, pressed && { backgroundColor: colors.separator }]}>
              <Text style={[styles.moreText, { color: colors.accent }]}>Show more</Text>
            </Pressable>
          ) : null}
        </Section>
      )}
    </Screen>
  );
}

function Summary({ result, colors, diffColors }: { result: JsonDiff; colors: ThemeColors; diffColors: DiffColors }) {
  return (
    <View
      style={styles.summary}
      accessible
      accessibilityLabel={`${result.added} added, ${result.removed} removed, ${result.changed} changed`}>
      <Text style={[styles.summaryItem, { color: diffColors.addedSign }]}>{`+${result.added} added`}</Text>
      <Text style={[styles.summaryItem, { color: diffColors.removedSign }]}>{`−${result.removed} removed`}</Text>
      <Text style={[styles.summaryItem, { color: colors.text }]}>{`~${result.changed} changed`}</Text>
    </View>
  );
}

function shorten(text: string): string {
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
}

const ChangeItem = memo(function ChangeItem({
  change,
  colors,
  diffColors,
}: {
  change: Change;
  colors: ThemeColors;
  diffColors: DiffColors;
}) {
  const path = formatPath(change.path);
  const lines: { sign: '+' | '-'; text: string }[] =
    change.type === 'changed'
      ? [
          { sign: '-', text: valueText(change.from) },
          { sign: '+', text: valueText(change.to) },
        ]
      : [{ sign: change.type === 'added' ? '+' : '-', text: valueText(change.value) }];
  const label =
    change.type === 'changed'
      ? `Changed ${path || 'the whole document'} from ${lines[0].text} to ${lines[1].text}`
      : `${change.type === 'added' ? 'Added' : 'Removed'} ${path || 'the whole document'}: ${lines[0].text}`;
  return (
    <View style={styles.change} accessible accessibilityLabel={shorten(label)}>
      <Text selectable style={[styles.path, { color: path ? colors.text : colors.textSecondary }]}>
        {path || 'Whole document'}
      </Text>
      {lines.map((line) => (
        <View
          key={line.sign}
          style={[
            styles.valueLine,
            { backgroundColor: line.sign === '+' ? diffColors.addedLine : diffColors.removedLine },
          ]}>
          <Text
            style={[styles.sign, { color: line.sign === '+' ? diffColors.addedSign : diffColors.removedSign }]}>
            {line.sign === '+' ? '+' : '−'}
          </Text>
          <Text selectable style={[styles.code, styles.valueText, { color: colors.text }]}>
            {shorten(line.text)}
          </Text>
        </View>
      ))}
    </View>
  );
});

const TreeLine = memo(function TreeLine({
  row,
  colors,
  diffColors,
}: {
  row: TreeRow;
  colors: ThemeColors;
  diffColors: DiffColors;
}) {
  const added = row.mark === 'added';
  const removed = row.mark === 'removed';
  return (
    <View
      style={[
        styles.treeRow,
        added && { backgroundColor: diffColors.addedLine },
        removed && { backgroundColor: diffColors.removedLine },
      ]}
      accessible={added || removed}
      accessibilityLabel={added ? `Added: ${row.text}` : removed ? `Removed: ${row.text}` : undefined}>
      <Text style={[styles.sign, { color: added ? diffColors.addedSign : diffColors.removedSign }]}>
        {added ? '+' : removed ? '−' : ' '}
      </Text>
      <Text
        selectable
        style={[
          styles.code,
          styles.treeText,
          { color: colors.text, paddingLeft: Math.min(row.depth, MAX_INDENT_LEVELS) * 12 },
        ]}>
        {shorten(row.text)}
      </Text>
    </View>
  );
});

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
  change: {
    paddingVertical: 10,
    gap: 4,
  },
  path: {
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 13,
    fontWeight: '600',
  },
  valueLine: {
    flexDirection: 'row',
    paddingVertical: 2,
    paddingLeft: 8,
  },
  valueText: {
    flex: 1,
    paddingRight: 14,
  },
  sign: {
    width: 14,
    fontFamily: monoFont,
    fontSize: FONT_SIZE,
    lineHeight: 17,
    fontWeight: '700',
  },
  code: {
    fontFamily: monoFont,
    fontSize: FONT_SIZE,
    lineHeight: 17,
  },
  tree: {
    paddingVertical: 6,
  },
  treeRow: {
    flexDirection: 'row',
    paddingVertical: 1,
    paddingLeft: 8,
  },
  treeText: {
    flex: 1,
    paddingRight: 8,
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
