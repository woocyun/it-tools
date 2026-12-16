import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Section, SectionFooter } from '@/components/section';
import { announceCopied, useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { useTheme, type ThemeColors } from '@/theme';

import {
  addRecent,
  baseVariant,
  codePointsText,
  emojiEscapes,
  emojiTable,
  gridRows,
  searchEmoji,
  SKIN_TONE_INDEXES,
  SKIN_TONES,
  withTone,
  withTones,
  type Emoji,
  type EmojiTable,
  type EmojiVariant,
  type SkinTone,
} from './emoji';

const GROUP_ICONS: Record<string, SFSymbol> = {
  'Smileys & Emotion': 'face.smiling',
  'People & Body': 'hand.wave',
  'Animals & Nature': 'pawprint',
  'Food & Drink': 'fork.knife',
  'Travel & Places': 'car',
  Activities: 'soccerball',
  Objects: 'lightbulb',
  Symbols: 'heart',
  Flags: 'flag',
};

/** The raised hand, shown with each skin tone in the tone selector. */
const HAND = String.fromCodePoint(0x270b);

const PADDING = 16;
const HEADER_HEIGHT = 44;
const MIN_CELL = 44;
/**
 * Group headers have a fixed height, so the grid can jump to a group without measuring, and
 * their text grows with the text size only up to this: 1.6 times 13 points fits in 44.
 */
const HEADER_MAX_FONT_SCALE = 1.6;

type Item =
  | { kind: 'header'; key: string; title: string; count: number }
  | { kind: 'row'; key: string; emoji: readonly Emoji[] };

/** The list's items, each with its offset from the top of the list's items, and where each group starts. */
function layoutItems(groups: ReturnType<typeof searchEmoji>, columns: number, cell: number) {
  const items: Item[] = [];
  const offsets: number[] = [];
  const groupStarts: { name: string; index: number; offset: number }[] = [];
  let offset = 0;
  for (const group of groups) {
    groupStarts.push({ name: group.name, index: items.length, offset });
    items.push({ kind: 'header', key: `h:${group.name}`, title: group.name, count: group.emoji.length });
    offsets.push(offset);
    offset += HEADER_HEIGHT;
    gridRows(group.emoji, columns).forEach((emoji, index) => {
      items.push({ kind: 'row', key: `r:${group.name}:${index}`, emoji });
      offsets.push(offset);
      offset += cell;
    });
  }
  return { items, offsets, groupStarts, length: offset };
}

type CellProps = {
  variant: EmojiVariant;
  emoji: Emoji;
  size: number;
  onCopy: (variant: EmojiVariant) => void;
  onDetails: (emoji: Emoji) => void;
};

/** One emoji in the grid: tap copies it, touch and hold opens its details. */
function EmojiCell({ variant, emoji, size, onCopy, onDetails }: CellProps) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={variant.name}
      accessibilityHint="Copies the emoji"
      accessibilityActions={[{ name: 'details', label: emoji.tones ? 'Details and skin tones' : 'Details' }]}
      onAccessibilityAction={() => onDetails(emoji)}
      onPress={() => onCopy(variant)}
      onLongPress={() => onDetails(emoji)}
      delayLongPress={350}
      style={({ pressed }) => [
        styles.cell,
        { width: size, height: size },
        pressed && { backgroundColor: colors.separator },
      ]}>
      <Text allowFontScaling={false} style={[styles.cellText, { fontSize: Math.round(size * 0.64) }]}>
        {variant.text}
      </Text>
    </Pressable>
  );
}

type RowProps = {
  emoji: readonly Emoji[];
  tone: SkinTone | null;
  cell: number;
  onCopy: (variant: EmojiVariant) => void;
  onDetails: (emoji: Emoji) => void;
};

const EmojiRow = memo(function EmojiRow({ emoji, tone, cell, onCopy, onDetails }: RowProps) {
  return (
    <View style={[styles.row, { height: cell }]}>
      {emoji.map((entry) => (
        <EmojiCell
          key={entry.text}
          emoji={entry}
          variant={withTone(entry, tone)}
          size={cell}
          onCopy={onCopy}
          onDetails={onDetails}
        />
      ))}
    </View>
  );
});

/** The default yellow and the five skin tones, applied to every emoji that takes one. */
function ToneSelector({ tone, onChange, colors }: { tone: SkinTone | null; onChange: (tone: SkinTone | null) => void; colors: ThemeColors }) {
  const choices: (SkinTone | null)[] = [null, ...SKIN_TONE_INDEXES];
  return (
    <View style={styles.toneRow} accessibilityRole="radiogroup" accessibilityLabel="Skin tone">
      <Text style={[styles.toneLabel, { color: colors.text }]}>Skin tone</Text>
      <View style={styles.toneChoices}>
        {choices.map((choice) => {
          const selected = choice === tone;
          return (
            <Pressable
              key={choice ?? 'none'}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={choice === null ? 'Default, no skin tone' : SKIN_TONES[choice].name}
              onPress={() => onChange(choice)}
              hitSlop={2}
              style={[styles.toneChoice, selected && { backgroundColor: colors.control, borderColor: colors.accent }]}>
              <Text allowFontScaling={false} style={styles.toneEmoji}>
                {choice === null ? HAND : HAND + String.fromCodePoint(SKIN_TONES[choice].code)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The emoji copied since the screen opened, latest first. Kept in memory only. */
function RecentRow({ recent, onCopy, colors }: { recent: readonly EmojiVariant[]; onCopy: (variant: EmojiVariant) => void; colors: ThemeColors }) {
  return (
    <View style={styles.recent}>
      <Text accessibilityRole="header" style={[styles.recentTitle, { color: colors.textSecondary }]}>
        Recently copied
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={[styles.recentCard, { backgroundColor: colors.card }]}
        contentContainerStyle={styles.recentContent}>
        {recent.map((variant) => (
          <Pressable
            key={variant.text}
            accessibilityRole="button"
            accessibilityLabel={variant.name}
            accessibilityHint="Copies the emoji again"
            onPress={() => onCopy(variant)}
            style={({ pressed }) => [styles.recentCell, pressed && { backgroundColor: colors.separator }]}>
            <Text allowFontScaling={false} style={styles.recentText}>
              {variant.text}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** A choosable variant in the detail sheet. */
function VariantCell({ variant, selected, onPress, colors }: { variant: EmojiVariant; selected: boolean; onPress: () => void; colors: ThemeColors }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={variant.name}
      onPress={onPress}
      style={[styles.variant, selected && { backgroundColor: colors.control, borderColor: colors.accent }]}>
      <Text allowFontScaling={false} style={styles.variantText}>
        {variant.text}
      </Text>
    </Pressable>
  );
}

/** Name, code points, escapes and skin tones of one emoji, in a sheet. */
function DetailSheet({
  emoji,
  initialTone,
  onCopy,
  onClose,
}: {
  emoji: Emoji;
  initialTone: SkinTone | null;
  onCopy: (variant: EmojiVariant) => void;
  onClose: () => void;
}) {
  const colors = useTheme();
  const [tones, setTones] = useState<readonly SkinTone[]>(emoji.tones && initialTone !== null ? [initialTone] : []);
  const { copiedKey, copy } = useCopy();
  const variant = withTones(emoji, tones);
  const same = (other: readonly SkinTone[]) =>
    other.length === 0 ? tones.length === 0 : tones.length > 0 && (tones[1] ?? tones[0]) === (other[1] ?? other[0]) && tones[0] === other[0];
  const copied = copiedKey === 'emoji';

  return (
    <View style={[styles.sheet, { backgroundColor: colors.background }]}>
      <View style={styles.sheetBar}>
        <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.text }]}>
          Emoji
        </Text>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
          <Text style={[styles.done, { color: colors.accent }]}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.sheetContent}>
        <View style={styles.hero} accessible accessibilityLabel={variant.name}>
          <Text allowFontScaling={false} style={styles.heroEmoji}>
            {variant.text}
          </Text>
          <Text selectable style={[styles.heroName, { color: colors.text }]}>
            {variant.name}
          </Text>
          <Text style={[styles.heroMeta, { color: colors.textSecondary }]}>
            {[emoji.group, emoji.subgroup.replaceAll('-', ' '), `Emoji ${emoji.version}`].join(' \u00B7 ')}
          </Text>
        </View>

        <View style={styles.buttonRow}>
          <Button
            title={copied ? 'Copied' : 'Copy emoji'}
            onPress={() => {
              void copy('emoji', variant.text);
              onCopy(variant);
            }}
          />
        </View>

        {emoji.tones ? (
          <Section
            title="Skin tones"
            footer={
              emoji.tones.mixed
                ? 'The grid gives each person a tone: rows for the first person, columns for the second.'
                : undefined
            }>
            <View style={styles.variants} accessibilityRole="radiogroup">
              <VariantCell variant={baseVariant(emoji)} selected={same([])} onPress={() => setTones([])} colors={colors} />
              {SKIN_TONE_INDEXES.map((tone) => (
                <VariantCell
                  key={tone}
                  variant={withTones(emoji, [tone])}
                  selected={same([tone])}
                  onPress={() => setTones([tone])}
                  colors={colors}
                />
              ))}
            </View>
            {emoji.tones.mixed ? (
              <View style={styles.mixed} accessibilityRole="radiogroup">
                {SKIN_TONE_INDEXES.map((first) => (
                  <View key={first} style={styles.mixedRow}>
                    {SKIN_TONE_INDEXES.map((second) => (
                      <VariantCell
                        key={second}
                        variant={withTones(emoji, [first, second])}
                        selected={same([first, second])}
                        onPress={() => setTones(first === second ? [first] : [first, second])}
                        colors={colors}
                      />
                    ))}
                  </View>
                ))}
              </View>
            ) : null}
          </Section>
        ) : null}

        <Section title="Code points">
          <ValueRow value={codePointsText(variant.text)} copied={copiedKey === 'code-points'} onCopy={() => copy('code-points', codePointsText(variant.text))} />
        </Section>

        <Section title="Escapes" footer={emoji.keywords.length > 0 ? `Keywords: ${emoji.keywords.join(', ')}.` : undefined}>
          {emojiEscapes(variant.text).map((escape) => (
            <ValueRow
              key={escape.style}
              label={escape.label}
              value={escape.value}
              layout="stacked"
              copied={copiedKey === escape.style}
              onCopy={() => copy(escape.style, escape.value)}
            />
          ))}
        </Section>
      </ScrollView>
    </View>
  );
}

export function EmojiPickerScreen() {
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const [table, setTable] = useState<EmojiTable | null>(null);
  const [query, setQuery] = useState('');
  const [tone, setTone] = useState<SkinTone | null>(null);
  const [recent, setRecent] = useState<EmojiVariant[]>([]);
  const [copied, setCopied] = useState<EmojiVariant | null>(null);
  const [detail, setDetail] = useState<Emoji | null>(null);
  const [listHeader, setListHeader] = useState(0);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const list = useRef<FlatList<Item>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reads the table once the screen is up, so that opening the tool does not wait for it.
  useEffect(() => {
    const load = setTimeout(() => setTable(emojiTable()), 0);
    return () => {
      clearTimeout(load);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const columns = Math.max(6, Math.floor((width - PADDING * 2) / MIN_CELL));
  const cell = (width - PADDING * 2) / columns;
  const groups = useMemo(() => (table ? searchEmoji(table, query) : []), [table, query]);
  const layout = useMemo(() => layoutItems(groups, columns, cell), [groups, columns, cell]);
  const nothing = table !== null && groups.length === 0;

  const copyVariant = useCallback((variant: EmojiVariant) => {
    void Clipboard.setStringAsync(variant.text);
    announceCopied(variant.name);
    setRecent((current) => addRecent(current, variant));
    setCopied(variant);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 1500);
  }, []);
  const openDetails = useCallback((emoji: Emoji) => setDetail(emoji), []);

  const getItemLayout = useCallback(
    (_: ArrayLike<Item> | null | undefined, index: number) => ({
      index,
      offset: listHeader + layout.offsets[index],
      length: layout.items[index].kind === 'header' ? HEADER_HEIGHT : cell,
    }),
    [layout, listHeader, cell],
  );

  function jumpTo(name: string) {
    const start = layout.groupStarts.find((group) => group.name === name);
    if (!start) return;
    list.current?.scrollToOffset({ offset: listHeader + start.offset, animated: false });
    setActiveGroup(name);
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = event.nativeEvent.contentOffset.y + event.nativeEvent.contentInset.top - listHeader + HEADER_HEIGHT;
    let current = layout.groupStarts[0]?.name ?? null;
    for (const start of layout.groupStarts) if (start.offset <= y) current = start.name;
    if (current !== activeGroup) setActiveGroup(current);
  }

  const shown = new Set(groups.map((group) => group.name));

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { backgroundColor: colors.background }]}>
      {/* The search field and group bar stay put above the list, so the header must not lie over them. */}
      <Stack.Screen
        options={{ headerTransparent: false, headerShadowVisible: false, headerStyle: { backgroundColor: colors.background } }}
      />
      <View style={styles.top}>
        <View style={[styles.searchCard, { backgroundColor: colors.card }]}>
          <TextInput
            {...literalTextInput}
            accessibilityLabel="Search emoji"
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name or keyword"
            placeholderTextColor={colors.textSecondary}
            clearButtonMode="while-editing"
            returnKeyType="search"
            style={[styles.input, { color: colors.text }]}
          />
        </View>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={styles.groupBar} accessibilityRole="tablist">
            {(table?.groups ?? []).map((group) => {
              const available = shown.has(group.name);
              const active = activeGroup === group.name && available;
              return (
                <Pressable
                  key={group.name}
                  accessibilityRole="tab"
                  accessibilityLabel={group.name}
                  accessibilityState={{ selected: active, disabled: !available }}
                  disabled={!available}
                  onPress={() => jumpTo(group.name)}
                  hitSlop={4}
                  style={[styles.groupButton, active && { backgroundColor: colors.control }]}>
                  <SymbolView
                    name={GROUP_ICONS[group.name] ?? 'circle'}
                    size={18}
                    tintColor={available ? (active ? colors.accent : colors.textSecondary) : colors.separator}
                    weight="medium"
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      <FlatList
        ref={list}
        data={layout.items}
        keyExtractor={(item) => item.key}
        extraData={tone}
        getItemLayout={getItemLayout}
        renderItem={({ item }) =>
          item.kind === 'header' ? (
            <View style={styles.groupHeader}>
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                style={[styles.groupTitle, { color: colors.textSecondary }]}>
                {item.title}
              </Text>
              <Text
                maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                style={[styles.groupCount, { color: colors.textSecondary }]}>
                {item.count.toLocaleString('en-US')}
              </Text>
            </View>
          ) : (
            <EmojiRow emoji={item.emoji} tone={tone} cell={cell} onCopy={copyVariant} onDetails={openDetails} />
          )
        }
        ListHeaderComponent={
          <View onLayout={(event) => setListHeader(event.nativeEvent.layout.height)} style={styles.listHeader}>
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <ToneSelector tone={tone} onChange={setTone} colors={colors} />
            </View>
            {recent.length > 0 ? <RecentRow recent={recent} onCopy={copyVariant} colors={colors} /> : null}
            {!table ? (
              <SectionFooter>Reading the emoji{'\u2026'}</SectionFooter>
            ) : nothing ? (
              <SectionFooter>No emoji match {'\u201C'}{query.trim()}{'\u201D'}.</SectionFooter>
            ) : (
              <SectionFooter>Tap an emoji to copy it. Touch and hold for its code points, escapes and skin tones.</SectionFooter>
            )}
          </View>
        }
        ListFooterComponent={
          table && !nothing ? (
            <View style={styles.footer}>
              <SectionFooter>
                {table.all.length.toLocaleString('en-US')} emoji, {table.fullyQualifiedCount.toLocaleString('en-US')} with
                their skin-tone variants, from Unicode Emoji {table.emojiVersion}; keywords from CLDR {table.cldrVersion}.
                Recently copied emoji are kept only until you leave this screen.
              </SectionFooter>
            </View>
          ) : undefined
        }
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={onScroll}
        scrollEventThrottle={64}
        initialNumToRender={14}
        maxToRenderPerBatch={10}
        windowSize={9}
      />

      {copied ? (
        <View pointerEvents="none" style={styles.toastWrap}>
          <View style={[styles.toast, { backgroundColor: colors.neutralFill }]}>
            <Text allowFontScaling={false} style={styles.toastEmoji}>
              {copied.text}
            </Text>
            <Text numberOfLines={1} style={[styles.toastText, { color: colors.onFill }]}>
              Copied {copied.name}
            </Text>
          </View>
        </View>
      ) : null}

      <Modal visible={detail !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDetail(null)}>
        {detail ? <DetailSheet key={detail.text} emoji={detail} initialTone={tone} onCopy={copyVariant} onClose={() => setDetail(null)} /> : null}
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingHorizontal: PADDING,
    paddingBottom: 32,
  },
  top: {
    gap: 8,
    paddingHorizontal: PADDING,
    paddingTop: 12,
    paddingBottom: 4,
  },
  listHeader: {
    gap: 12,
    paddingTop: 8,
  },
  searchCard: {
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    fontSize: 17,
  },
  card: {
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  // The choices go under the label when they do not fit beside it.
  toneRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 8,
    rowGap: 4,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 4,
  },
  toneLabel: {
    fontSize: 16,
  },
  toneChoices: {
    flexDirection: 'row',
    gap: 2,
  },
  toneChoice: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toneEmoji: {
    fontSize: 22,
  },
  groupBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  groupButton: {
    width: 34,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recent: {
    gap: 8,
  },
  recentTitle: {
    marginLeft: 12,
    fontSize: 13,
    lineHeight: 18,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  recentCard: {
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  recentContent: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  recentCell: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentText: {
    fontSize: 28,
  },
  groupHeader: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
  groupTitle: {
    fontSize: 13,
    lineHeight: 18,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  groupCount: {
    fontSize: 13,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  cellText: {
    textAlign: 'center',
  },
  footer: {
    paddingTop: 16,
  },
  toastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 96,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '86%',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  toastEmoji: {
    fontSize: 22,
  },
  toastText: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  sheet: {
    flex: 1,
  },
  sheetBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 8,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  done: {
    fontSize: 17,
    fontWeight: '600',
  },
  sheetContent: {
    paddingHorizontal: PADDING,
    paddingBottom: 40,
    gap: 22,
  },
  hero: {
    alignItems: 'center',
    gap: 4,
    paddingTop: 4,
  },
  heroEmoji: {
    fontSize: 80,
  },
  heroName: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  heroMeta: {
    fontSize: 14,
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
  },
  variants: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    padding: 8,
  },
  variant: {
    width: 48,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  variantText: {
    fontSize: 30,
  },
  mixed: {
    paddingHorizontal: 8,
    paddingBottom: 8,
    gap: 2,
  },
  mixedRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
});
