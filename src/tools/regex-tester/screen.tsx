import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, useColorScheme, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  compileRegex,
  findMatches,
  MATCH_LIMIT,
  parseFlagLetters,
  replaceMatches,
  segments,
  type Group,
  type Match,
  type RegexFlags,
} from './regex';

const FLAGS: readonly { key: keyof RegexFlags; label: string }[] = [
  { key: 'global', label: 'Global (g)' },
  { key: 'ignoreCase', label: 'Ignore case (i)' },
  { key: 'multiline', label: 'Multiline (m)' },
  { key: 'dotAll', label: 'Dot matches newline (s)' },
  { key: 'unicode', label: 'Unicode (u)' },
  { key: 'sticky', label: 'Sticky (y)' },
];

/**
 * Matching waits for this pause in typing. A regex cannot be stopped once it runs, so a pattern that backtracks
 * badly is better run once than on every keystroke.
 */
const TYPING_PAUSE_MS = 300;

/** Two colors that alternate, so that matches next to each other can be told apart. */
const HIGHLIGHTS = {
  light: ['#FFE07A', '#B9DBFF'],
  dark: ['#6B5000', '#1D4A80'],
} as const;

const SYNTAX_NOTE =
  "JavaScript syntax, run by the app's own engine (Hermes). Lookbehind, named groups and \\p{…} with the Unicode " +
  'flag work. The v flag and inline modifiers such as (?i:…) do not.';

/** A value is shown up to this many code units. Copying takes all of it. */
const SHOWN_LENGTH = 300;

function useAfterPause<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** The start of a long value, without cutting a character written as two code units in half. */
function shorten(value: string, length = SHOWN_LENGTH): string {
  if (value.length <= length) return value;
  const last = value.charCodeAt(length - 1);
  return `${value.slice(0, last >= 0xd800 && last <= 0xdbff ? length - 1 : length)}…`;
}

function span(start: number, end: number): string {
  return `${start}–${end}`;
}

export function RegexTesterScreen() {
  const colors = useTheme();
  const highlights = HIGHLIGHTS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  // Another tool, such as the regex cheatsheet, can open this one with a pattern to try.
  const opened = useLocalSearchParams<{ pattern?: string; flags?: string; text?: string; replacement?: string }>();
  const [patternInput, setPatternInput] = useState(opened.pattern ?? '');
  const [textInput, setTextInput] = useState(opened.text ?? '');
  const [replacementInput, setReplacementInput] = useState(opened.replacement ?? '');
  const [flags, setFlags] = useState<RegexFlags>(() =>
    opened.flags === undefined
      ? { global: true, ignoreCase: false, multiline: false, dotAll: false, unicode: false, sticky: false }
      : parseFlagLetters(opened.flags),
  );
  const { copiedKey, copy } = useCopy();

  // Flags apply at once; typed text waits for a pause.
  const pattern = useAfterPause(patternInput, TYPING_PAUSE_MS);
  const text = useAfterPause(textInput, TYPING_PAUSE_MS);
  const replacement = useAfterPause(replacementInput, TYPING_PAUSE_MS);

  const compiled = useMemo(() => (pattern === '' ? null : compileRegex(pattern, flags)), [pattern, flags]);
  const regex = compiled?.ok ? compiled.regex : null;
  const result = useMemo(() => (regex ? findMatches(regex, text) : null), [regex, text]);
  const highlighted = useMemo(() => (result ? segments(text, result.matches) : null), [text, result]);
  const replaced = useMemo(
    () => (regex && replacement !== '' ? replaceMatches(regex, text, replacement) : null),
    [regex, text, replacement],
  );
  const count = result ? `${result.matches.length}${result.limited ? '+' : ''}` : '';
  const empty = result?.matches.some((match) => match.start === match.end) ?? false;

  function setFlag(key: keyof RegexFlags, value: boolean) {
    setFlags((current) => ({ ...current, [key]: value }));
  }

  function clear() {
    setPatternInput('');
    setTextInput('');
    setReplacementInput('');
  }

  function groupRow(matchIndex: number, group: Group) {
    const key = `${matchIndex}.${group.number ?? group.name}`;
    const label = [group.number === null ? null : `Group ${group.number}`, group.name]
      .filter((part) => part !== null)
      .join(' · ');
    if (group.value === undefined) {
      return (
        <View key={key} accessible style={styles.absent}>
          <Text style={[styles.absentLabel, { color: colors.textSecondary }]}>{label}</Text>
          <Text style={[styles.absentNote, { color: colors.textSecondary }]}>Did not take part</Text>
        </View>
      );
    }
    const value = group.value;
    const where = group.start === undefined || group.end === undefined ? '' : ` · ${span(group.start, group.end)}`;
    return (
      <ValueRow
        key={key}
        label={value === '' ? `${label} · empty${where}` : `${label}${where}`}
        value={shorten(value)}
        layout={value === '' ? 'inline' : 'stacked'}
        copied={copiedKey === key}
        onCopy={() => copy(key, value)}
      />
    );
  }

  function matchSection(match: Match, index: number) {
    const key = `${index}`;
    return (
      <Section key={key} title={`Match ${index + 1}`}>
        <ValueRow
          label={match.value === '' ? 'Empty match' : 'Match'}
          value={shorten(match.value)}
          layout={match.value === '' ? 'inline' : 'stacked'}
          copied={copiedKey === key}
          onCopy={() => copy(key, match.value)}
        />
        <ValueRow
          label="Position"
          value={span(match.start, match.end)}
          copied={copiedKey === `${key}.position`}
          onCopy={() => copy(`${key}.position`, span(match.start, match.end))}
        />
        {match.groups.map((group) => groupRow(index, group))}
      </Section>
    );
  }

  return (
    <Screen>
      <View style={styles.section}>
        <Section title="Pattern">
          <TextInput
            accessibilityLabel="Regular expression"
            value={patternInput}
            onChangeText={setPatternInput}
            placeholder="Such as (?<year>\d{4})-(\d\d)"
            placeholderTextColor={colors.textSecondary}
            {...literalTextInput}
            style={[styles.input, styles.line, { color: colors.text }]}
          />
        </Section>
        {compiled && !compiled.ok ? (
          <SectionFooter danger>{compiled.error}</SectionFooter>
        ) : (
          <SectionFooter>{SYNTAX_NOTE}</SectionFooter>
        )}
      </View>

      <Section title="Flags">
        {FLAGS.map(({ key, label }) => (
          <SwitchRow key={key} label={label} value={flags[key]} onChange={(value) => setFlag(key, value)} />
        ))}
      </Section>

      <Section title="Test text">
        <TextInput
          accessibilityLabel="Text to test"
          value={textInput}
          onChangeText={setTextInput}
          placeholder="Type or paste text"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, styles.text, { color: colors.text }]}
        />
      </Section>

      <Section
        title="Replace with"
        footer="Optional. $& is the match, $1 a numbered group, $<name> a named group, $` and $' the text before and after it, $$ a dollar sign.">
        <TextInput
          accessibilityLabel="Replacement"
          value={replacementInput}
          onChangeText={setReplacementInput}
          placeholder="Such as $<year>/$2"
          placeholderTextColor={colors.textSecondary}
          {...literalTextInput}
          style={[styles.input, styles.line, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title="Clear"
          disabled={patternInput === '' && textInput === '' && replacementInput === ''}
          onPress={clear}
        />
      </View>

      {compiled?.ok && result ? (
        <Section
          title="Result"
          footer={[
            result.limited ? `Only the first ${MATCH_LIMIT} matches are found and shown.` : null,
            result.matches.length > 0 ? 'Positions count UTF-16 code units from 0, and end just past the match.' : null,
          ]
            .filter(Boolean)
            .join(' ') || undefined}>
          <ValueRow
            label="Matches"
            value={count}
            copied={copiedKey === 'count'}
            onCopy={() => copy('count', count)}
          />
          <ValueRow
            label="Regex"
            value={shorten(compiled.literal)}
            layout="stacked"
            copied={copiedKey === 'literal'}
            onCopy={() => copy('literal', compiled.literal)}
          />
        </Section>
      ) : null}

      {highlighted && result && result.matches.length > 0 ? (
        <Section
          title="Highlighted"
          footer={
            [
              highlighted.cut ? 'Only the start of the text is shown.' : null,
              empty ? 'Empty matches have no highlight.' : null,
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }>
          <Text selectable style={[styles.input, styles.highlighted, { color: colors.text }]}>
            {highlighted.parts.map((part, index) =>
              part.match === null ? (
                part.text
              ) : (
                <Text
                  key={index}
                  style={{ backgroundColor: highlights[part.match % 2], color: colors.text }}>
                  {part.text}
                </Text>
              ),
            )}
          </Text>
        </Section>
      ) : null}

      {replaced !== null ? (
        <Section
          title="Replaced"
          footer={replaced.length > SHOWN_LENGTH * 10 ? 'Only the start is shown. Copying takes all of it.' : undefined}>
          <ValueRow
            value={shorten(replaced, SHOWN_LENGTH * 10)}
            copied={copiedKey === 'replaced'}
            onCopy={() => copy('replaced', replaced)}
          />
        </Section>
      ) : null}

      {result?.matches.map(matchSection)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  input: {
    paddingHorizontal: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  line: {
    minHeight: 48,
  },
  text: {
    minHeight: 104,
    maxHeight: 240,
    paddingTop: 14,
    paddingBottom: 14,
    textAlignVertical: 'top',
  },
  highlighted: {
    paddingVertical: 14,
    lineHeight: 22,
  },
  absent: {
    justifyContent: 'center',
    gap: 2,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  absentLabel: {
    fontSize: 13,
  },
  absentNote: {
    fontSize: 15,
    fontStyle: 'italic',
  },
  actions: {
    flexDirection: 'row',
  },
});
