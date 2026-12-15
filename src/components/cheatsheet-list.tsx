import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
  type SectionListRenderItem,
} from 'react-native';

import {
  anglePlaceholder,
  filterSections,
  indexSections,
  splitDescription,
  splitPlaceholders,
  type CheatsheetEntry,
  type CheatsheetSection,
  type Segment,
} from '@/cheatsheet/cheatsheet';
import { literalTextInput } from '@/components/literal-text-input';
import { SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme, type ThemeColors } from '@/theme';

/** A second thing an entry can do besides copying, such as opening another tool with it. */
export type CheatsheetEntryAction<E extends CheatsheetEntry> = {
  /** Button text, such as "Try in regex tester". Also the VoiceOver action's name. */
  label: string;
  icon: SFSymbol;
  /** Whether the entry offers the action. Entries without it show no button. */
  available: (entry: E) => boolean;
  onPress: (entry: E) => void;
};

type CheatsheetListProps<E extends CheatsheetEntry> = {
  sections: readonly CheatsheetSection<E>[];
  /** Accessibility label of the search field, such as "Search Git commands". */
  searchLabel: string;
  searchPlaceholder?: string;
  /** Under the search field while something matches. */
  searchHint?: string;
  /** What the entries are, plural, for the "No … match" message. Defaults to "entries". */
  noun?: string;
  /** Under the last section, such as the version or source the list follows. */
  footer?: string;
  /**
   * What marks a placeholder in commands and in descriptions' code. Defaults to a lowercase
   * name in angle brackets (`<branch>`); null when snippets use angle brackets literally.
   */
  placeholder?: RegExp | null;
  /** Shown as a small button under the entries it is available for. */
  entryAction?: CheatsheetEntryAction<E>;
};

type ListSection<E> = { title: string; data: readonly E[] };

/**
 * A searchable reference list: a search field, then titled sections of entries. Each entry
 * shows its command in monospace, with placeholders marked, its description and any warning.
 * Tapping an entry copies its command. Rows are rendered lazily, so long lists stay smooth.
 */
export function CheatsheetList<E extends CheatsheetEntry>({
  sections,
  searchLabel,
  searchPlaceholder = 'Search',
  searchHint,
  noun = 'entries',
  footer,
  placeholder = anglePlaceholder,
  entryAction,
}: CheatsheetListProps<E>) {
  const colors = useTheme();
  const [query, setQuery] = useState('');
  const { copiedKey, copy } = useCopy();

  const indexed = useMemo(() => indexSections(sections), [sections]);
  const listSections = useMemo<ListSection<E>[]>(
    () => filterSections(indexed, query).map((section) => ({ title: section.title, data: section.entries })),
    [indexed, query],
  );
  const nothing = listSections.length === 0;

  const renderItem: SectionListRenderItem<E, ListSection<E>> = ({ item, index, section }) => {
    const key = `${section.title}\n${item.command}`;
    return (
      <EntryRow
        entry={item}
        first={index === 0}
        last={index === section.data.length - 1}
        copied={copiedKey === key}
        onCopy={() => copy(key, item.command)}
        placeholder={placeholder}
        action={
          entryAction?.available(item)
            ? { label: entryAction.label, icon: entryAction.icon, onPress: () => entryAction.onPress(item) }
            : undefined
        }
        colors={colors}
      />
    );
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { backgroundColor: colors.background }]}>
      <SectionList
        sections={listSections}
        keyExtractor={(entry, index) => `${entry.command}-${index}`}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            {section.title}
          </Text>
        )}
        renderSectionFooter={() => <View style={styles.sectionGap} />}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={[styles.searchCard, { backgroundColor: colors.card }]}>
              <TextInput
                {...literalTextInput}
                accessibilityLabel={searchLabel}
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={colors.textSecondary}
                clearButtonMode="while-editing"
                returnKeyType="search"
                style={[styles.input, { color: colors.text }]}
              />
            </View>
            {nothing ? (
              <SectionFooter>
                No {noun} match “{query.trim()}”.
              </SectionFooter>
            ) : searchHint ? (
              <SectionFooter>{searchHint}</SectionFooter>
            ) : null}
          </View>
        }
        ListFooterComponent={!nothing && footer ? <SectionFooter>{footer}</SectionFooter> : undefined}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        initialNumToRender={16}
        windowSize={11}
      />
    </KeyboardAvoidingView>
  );
}

type EntryRowProps = {
  entry: CheatsheetEntry;
  first: boolean;
  last: boolean;
  copied: boolean;
  onCopy: () => void;
  placeholder: RegExp | null;
  action?: { label: string; icon: SFSymbol; onPress: () => void };
  colors: ThemeColors;
};

function segmentStyle(segment: Segment, colors: ThemeColors) {
  if (segment.kind === 'placeholder') return [styles.code, styles.placeholder, { color: colors.accent }];
  if (segment.kind === 'code') return [styles.code, { color: colors.text }];
  return undefined;
}

function EntryRow({ entry, first, last, copied, onCopy, placeholder, action, colors }: EntryRowProps) {
  const command = splitPlaceholders(entry.command, placeholder);
  const description = splitDescription(entry.description, placeholder);
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card },
        first && styles.cardFirst,
        last && styles.cardLast,
      ]}>
      {first ? null : <View style={[styles.separator, { backgroundColor: colors.separator }]} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[entry.command, entry.description, entry.example, entry.warning]
          .filter(Boolean)
          .join('. ')
          .replaceAll('`', '')}
        accessibilityHint="Copies the command"
        accessibilityActions={action ? [{ name: 'secondary', label: action.label }] : undefined}
        onAccessibilityAction={action ? (event) => event.nativeEvent.actionName === 'secondary' && action.onPress() : undefined}
        onPress={onCopy}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
        <View style={styles.text}>
          <Text style={[styles.command, { color: colors.text }]}>
            {command.map((segment, index) => (
              <Text key={index} style={segment.kind === 'placeholder' ? [styles.placeholder, { color: colors.accent }] : undefined}>
                {segment.text}
              </Text>
            ))}
          </Text>
          <Text style={[styles.description, { color: colors.textSecondary }]}>
            {description.map((segment, index) => (
              <Text key={index} style={segmentStyle(segment, colors)}>
                {segment.text}
              </Text>
            ))}
          </Text>
          {entry.example ? (
            <Text style={[styles.example, { color: colors.textSecondary }]}>
              {splitDescription(entry.example, placeholder).map((segment, index) => (
                <Text key={index} style={segmentStyle(segment, colors)}>
                  {segment.text}
                </Text>
              ))}
            </Text>
          ) : null}
          {entry.warning ? (
            <View style={styles.warning}>
              <SymbolView
                name="exclamationmark.triangle.fill"
                size={12}
                tintColor={colors.danger}
                style={styles.warningIcon}
              />
              <Text style={[styles.warningText, { color: colors.danger }]}>
                {splitDescription(entry.warning, placeholder).map((segment, index) => (
                  <Text key={index} style={segment.kind === 'text' ? undefined : styles.code}>
                    {segment.text}
                  </Text>
                ))}
              </Text>
            </View>
          ) : null}
          {action ? (
            <Pressable
              accessible={false}
              onPress={action.onPress}
              hitSlop={8}
              style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}>
              <SymbolView name={action.icon} size={13} tintColor={colors.accent} weight="medium" style={styles.actionIcon} />
              <Text style={[styles.actionText, { color: colors.accent }]}>{action.label}</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.icon}>
          <SymbolView name={copied ? 'checkmark' : 'doc.on.doc'} size={16} tintColor={colors.accent} weight="medium" />
          {copied ? (
            <Text accessibilityLiveRegion="polite" style={[styles.copied, { color: colors.accent }]}>
              Copied
            </Text>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  header: {
    gap: 8,
    marginBottom: 22,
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
  sectionTitle: {
    marginLeft: 12,
    marginBottom: 8,
    fontSize: 13,
    lineHeight: 18,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  sectionGap: {
    height: 22,
  },
  card: {
    overflow: 'hidden',
  },
  cardFirst: {
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  cardLast: {
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 2,
    paddingVertical: 10,
  },
  text: {
    flex: 1,
    gap: 3,
  },
  command: {
    fontFamily: monoFont,
    fontSize: 14,
    fontWeight: '600',
  },
  code: {
    fontFamily: monoFont,
    fontSize: 13,
  },
  placeholder: {
    fontStyle: 'italic',
  },
  description: {
    fontSize: 14,
    lineHeight: 19,
  },
  example: {
    fontSize: 13,
    lineHeight: 18,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 2,
    paddingVertical: 2,
  },
  actionPressed: {
    opacity: 0.5,
  },
  actionIcon: {
    width: 13,
    height: 13,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '500',
  },
  warning: {
    flexDirection: 'row',
    gap: 5,
  },
  warningIcon: {
    width: 12,
    height: 12,
    marginTop: 3,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  // Wide enough for the "Copied" label, so the text beside it does not reflow when it shows.
  icon: {
    width: 52,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  copied: {
    fontSize: 11,
    fontWeight: '600',
  },
});
