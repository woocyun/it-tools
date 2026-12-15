import { SymbolView } from 'expo-symbols';
import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { monoFont, useTheme } from '@/theme';

import { DEFAULT_OPTIONS, normalizeAll, type Entry, type Options } from './email-normalizer';

/** Rows shown at most; copying takes every address. */
const SHOWN = 200;

export function EmailNormalizerScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<Options>(DEFAULT_OPTIONS);
  const { copiedKey, copy } = useCopy();

  // Typing into a long list does not wait for each keystroke to be normalized.
  const text = useDeferredValue(input);
  const result = useMemo(() => normalizeAll(text, options), [text, options]);
  const output = result.addresses.join('\n');

  function set<K extends keyof Options>(key: K) {
    return (value: Options[K]) => setOptions((current) => ({ ...current, [key]: value }));
  }

  return (
    <Screen>
      <Section
        title="Addresses"
        footer="One per line, or separated by commas or semicolons. Name <address> is read too. This checks the form of each address, not that its mailbox exists.">
        <TextInput
          accessibilityLabel="Email addresses"
          value={input}
          onChangeText={setInput}
          placeholder={'Jane Doe <jane.doe+news@example.com>\nsomeone@example.org'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'all' ? 'Copied' : 'Copy all'}
          disabled={result.addresses.length === 0}
          onPress={() => copy('all', output)}
        />
      </View>

      {result.entries.length > 0 ? (
        <Section
          title="Result"
          footer={
            [summary(result.entries.length, result.addresses.length, result.invalid, result.duplicates, options.dedupe), result.entries.length > SHOWN ? `The first ${SHOWN} are shown. Copy all takes every address.` : '']
              .filter(Boolean)
              .join(' ')
          }>
          {result.entries.slice(0, SHOWN).map((entry, index) => (
            <EntryRow
              key={index}
              entry={entry}
              dropped={entry.ok && entry.duplicateOf !== undefined && options.dedupe}
              copied={copiedKey === `row-${index}`}
              onCopy={entry.ok ? () => copy(`row-${index}`, entry.normalized) : undefined}
            />
          ))}
        </Section>
      ) : null}

      <Section
        title="Case"
        footer="The domain is always trimmed and lowercased. RFC 5321 lets the part before the @ be case-sensitive, but nearly every provider ignores case.">
        <SwitchRow label="Lowercase the part before @" value={options.lowercaseLocal} onChange={set('lowercaseLocal')} />
      </Section>

      <Section
        title="Sub-addressing"
        footer="Removes a tag such as +news at Gmail, Outlook.com, Hotmail, Live, MSN, iCloud (undocumented by Apple), Fastmail and Proton, and -keyword at Yahoo, whose disposable addresses then group under their nickname. Other domains keep their tags unless the second switch is on.">
        <SwitchRow label="Remove tags at known providers" value={options.removeTags} onChange={set('removeTags')} />
        <SwitchRow label="Remove + tags at all domains" value={options.tagsForAllDomains} onChange={set('tagsForAllDomains')} />
      </Section>

      <Section
        title="Gmail"
        footer="Gmail ignores dots before the @, and googlemail.com is the same mailbox as gmail.com. Google Workspace addresses on other domains keep their dots.">
        <SwitchRow label="Remove dots at Gmail" value={options.gmailDots} onChange={set('gmailDots')} />
        <SwitchRow label="googlemail.com to gmail.com" value={options.googlemail} onChange={set('googlemail')} />
      </Section>

      <Section
        title="Proton"
        footer="Proton ignores dots, underscores and hyphens in user names at proton.me, protonmail.com, protonmail.ch and pm.me. Custom domains hosted at Proton keep them.">
        <SwitchRow label="Remove . _ - at Proton" value={options.protonSeparators} onChange={set('protonSeparators')} />
      </Section>

      <Section
        title="Domain and list"
        footer={'An internationalized domain such as b\u00fccher.example is written in its ASCII (Punycode) form, xn--bcher-kva.example, so both spellings compare equal.'}>
        <SwitchRow label="Domain in ASCII (Punycode)" value={options.asciiDomain} onChange={set('asciiDomain')} />
        <SwitchRow label="Remove duplicates" value={options.dedupe} onChange={set('dedupe')} />
      </Section>

      <Section title="Syntax checked">
        <Text style={[styles.paragraph, { color: colors.text }]}>
          A practical subset of RFC 5322. Before the @: words of letters, digits and {"!#$%&'*+-/=?^_`{|}~"} joined by
          single dots, or a quoted string of printable ASCII. After it: a host name with at least one dot. Not accepted:
          comments, obsolete forms, IP address literals and non-ASCII before the @ (RFC 6531). At most 64 characters
          before the @ and 254 in all.
        </Text>
      </Section>
    </Screen>
  );
}

type EntryRowProps = {
  entry: Entry;
  /** Whether a duplicate is left out of the list. */
  dropped: boolean;
  copied: boolean;
  onCopy?: () => void;
};

function EntryRow({ entry, dropped, copied, onCopy }: EntryRowProps) {
  const colors = useTheme();
  if (!entry.ok) {
    return (
      <View style={styles.row} accessible accessibilityLabel={`${entry.input}, not valid: ${entry.reason}`}>
        <View style={styles.text}>
          <Text selectable style={[styles.value, { color: colors.text }]}>
            {entry.input}
          </Text>
          <Text style={[styles.note, { color: colors.danger }]}>{entry.reason}</Text>
        </View>
        <SymbolView name="exclamationmark.triangle" size={18} tintColor={colors.danger} />
      </View>
    );
  }
  const notes = [
    entry.name ? `Name: ${entry.name}` : '',
    entry.input !== entry.normalized ? `From ${entry.name ? entry.input.slice(entry.input.lastIndexOf('<')) : entry.input}` : '',
    capitalize(entry.changes.join(', ')),
    entry.provider ? `${entry.provider} rules` : '',
    entry.duplicateOf !== undefined ? (dropped ? 'Duplicate, left out' : 'Duplicate') : '',
  ].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[entry.normalized, ...notes].join(', ')}
      accessibilityHint="Copies the address"
      onPress={onCopy}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      <View style={styles.text}>
        <Text selectable style={[styles.value, { color: dropped ? colors.textSecondary : colors.text }, dropped && styles.struck]}>
          {entry.normalized}
        </Text>
        {notes.length > 0 ? <Text style={[styles.note, { color: colors.textSecondary }]}>{notes.join('\n')}</Text> : null}
      </View>
      <SymbolView name={copied ? 'checkmark' : 'doc.on.doc'} size={18} tintColor={colors.accent} />
    </Pressable>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function summary(entries: number, kept: number, invalid: number, duplicates: number, dedupe: boolean): string {
  const count = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 'es'}`;
  const parts = [`${count(entries, 'address')} in, ${count(kept, 'address')} in the list.`];
  if (invalid > 0) parts.push(`${invalid.toLocaleString('en-US')} not valid.`);
  if (duplicates > 0) parts.push(`${duplicates.toLocaleString('en-US')} duplicate${duplicates === 1 ? '' : 's'}${dedupe ? ' left out' : ''}.`);
  return parts.join(' ');
}

const styles = StyleSheet.create({
  input: {
    minHeight: 104,
    maxHeight: 240,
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: {
    flex: 1,
    gap: 3,
  },
  value: {
    fontFamily: monoFont,
    fontSize: 15,
  },
  note: {
    fontSize: 13,
  },
  paragraph: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    lineHeight: 21,
  },
  struck: {
    textDecorationLine: 'line-through',
  },
});
