import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { HEADER_LENGTH, typeFromContent, type FileType } from '@/file-type/detect';
import { monoFont, useTheme } from '@/theme';

import { COMMON_TYPES } from './descriptions';
import {
  commonTypes,
  mediaTypeTable,
  searchMediaTypes,
  statusText,
  typeForExtension,
  type Match,
  type MediaType,
  type MediaTypeTable,
} from './lookup';

type Copy = { copiedKey: string | null; copy: (key: string, text: string) => void };

/** One type: its name, description, status and extensions. The row copies the type; each extension copies itself. */
function TypeRow({ entry, note, copy }: { entry: MediaType; note?: string; copy: Copy }) {
  const colors = useTheme();
  const copied = copy.copiedKey === entry.type;
  const status = [statusText(entry), note].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[entry.type, entry.description, status, entry.extensions.map((e) => `.${e}`).join(', ')]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint="Copies the type"
      accessibilityActions={entry.extensions.map((extension) => ({ name: extension, label: `Copy .${extension}` }))}
      onAccessibilityAction={(event) => copy.copy(`${entry.type} .${event.nativeEvent.actionName}`, `.${event.nativeEvent.actionName}`)}
      onPress={() => copy.copy(entry.type, entry.type)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
      <View style={styles.rowText}>
        <Text selectable style={[styles.type, { color: colors.text }]}>
          {entry.type}
        </Text>
        {entry.description ? <Text style={[styles.description, { color: colors.text }]}>{entry.description}</Text> : null}
        <Text style={[styles.status, { color: entry.status === 'deprecated' ? colors.danger : colors.textSecondary }]}>
          {status}
        </Text>
        {entry.extensions.length > 0 ? (
          <View style={styles.extensions}>
            {entry.extensions.map((extension) => {
              const key = `${entry.type} .${extension}`;
              return (
                <Pressable
                  key={extension}
                  accessible={false}
                  hitSlop={4}
                  onPress={() => copy.copy(key, `.${extension}`)}
                  style={({ pressed }) => [styles.chip, { backgroundColor: colors.control }, pressed && styles.pressed]}>
                  <SymbolView
                    name={copy.copiedKey === key ? 'checkmark' : 'doc.on.doc'}
                    size={11}
                    tintColor={colors.accent}
                    weight="medium"
                    style={styles.chipIcon}
                  />
                  <Text style={[styles.chipText, { color: colors.accent }]}>.{extension}</Text>
                </Pressable>
              );
            })}
          </View>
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
  );
}

/** A label and a text that is not a value to copy. */
function PlainRow({ label, value }: { label: string; value: string }) {
  const colors = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.plainRow}>
      <Text style={[styles.plainLabel, { color: colors.text }]}>{label}</Text>
      <Text style={[styles.plainValue, { color: colors.textSecondary }]}>{value}</Text>
    </View>
  );
}

/** Splits search results into a section for exact matches and one for the rest. */
function resultSections(matches: readonly Match[], label: string): { title: string; matches: Match[] }[] {
  const exact = matches.filter((match) => match.kind !== 'partial');
  const partial = matches.filter((match) => match.kind === 'partial');
  return [
    { title: label, matches: exact },
    { title: exact.length > 0 ? 'Related' : 'Matches', matches: partial },
  ].filter((section) => section.matches.length > 0);
}

type Picked =
  | { kind: 'reading'; name: string }
  | { kind: 'done'; name: string; content: FileType | null; byName: MediaType | null; reported?: string }
  | { kind: 'error'; name: string; message: string };

/** Picks a file and finds its type from its first bytes and from its name. Only the first bytes are read. */
function FileSection({ table, copy }: { table: MediaTypeTable; copy: Copy }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const latest = useRef(0);

  async function choose() {
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: false, multiple: false });
    if (result.canceled || result.assets.length === 0) return;
    const asset = result.assets[0];
    const run = ++latest.current;
    setPicked({ kind: 'reading', name: asset.name });
    const file = new File(asset.uri);
    try {
      const handle = file.open();
      let header: Uint8Array;
      try {
        header = await handle.readBytes(HEADER_LENGTH);
      } finally {
        handle.close();
      }
      if (run !== latest.current) return;
      setPicked({
        kind: 'done',
        name: asset.name,
        content: typeFromContent(header),
        byName: typeForExtension(table, asset.name),
        reported: asset.mimeType ?? undefined,
      });
    } catch (error) {
      if (run !== latest.current) return;
      setPicked({
        kind: 'error',
        name: asset.name,
        message: `The file could not be read: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      // The picker imported a copy into the app's temporary folder; the original stays in Files.
      try {
        if (file.exists) file.delete();
      } catch {
        // iOS also clears the temporary folder.
      }
    }
  }

  const row = (key: string, label: string, value: string | null, none: string) =>
    value ? (
      <ValueRow key={key} label={label} value={value} copied={copy.copiedKey === `file-${key}`} onCopy={() => copy.copy(`file-${key}`, value)} />
    ) : (
      <PlainRow key={key} label={label} value={none} />
    );

  return (
    <Section
      title="Identify a file"
      footer={
        picked?.kind === 'error' ? (
          <SectionFooter danger>{picked.message}</SectionFooter>
        ) : picked?.kind === 'done' ? (
          <SectionFooter>
            {picked.content
              ? `Its first bytes say ${picked.content.name}.`
              : 'Its first bytes match none of the about 45 formats the app recognizes, such as plain text.'}{' '}
            Only the first {HEADER_LENGTH} bytes are read, on the device.
          </SectionFooter>
        ) : (
          <SectionFooter>Pick a file to see its type from its first bytes and from its name. It is not uploaded.</SectionFooter>
        )
      }>
      <View style={styles.buttonRow}>
        <Button title={picked ? 'Choose another file' : 'Choose a file'} variant="secondary" onPress={choose} />
      </View>
      {picked ? row('name', 'Name', picked.name, picked.name) : null}
      {picked?.kind === 'reading' ? row('reading', 'Type', null, 'Reading…') : null}
      {picked?.kind === 'done' ? row('content', 'From content', picked.content?.mime ?? null, 'Not recognized') : null}
      {picked?.kind === 'done' ? row('extension', 'From name', picked.byName?.type ?? null, 'Unknown extension') : null}
      {picked?.kind === 'done' && picked.reported ? row('reported', 'iOS says', picked.reported, picked.reported) : null}
    </Section>
  );
}

export function MimeTypesScreen() {
  const colors = useTheme();
  const [query, setQuery] = useState('');
  const [table, setTable] = useState<MediaTypeTable | null>(null);
  const { copiedKey, copy } = useCopy();
  const copier: Copy = { copiedKey, copy };

  // Reads the table once the screen is up, so that opening the tool does not wait for it.
  useEffect(() => {
    const timer = setTimeout(() => setTable(mediaTypeTable()), 0);
    return () => clearTimeout(timer);
  }, []);

  const result = useMemo(() => (table ? searchMediaTypes(table, query) : null), [table, query]);
  const common = useMemo(() => (table ? commonTypes(table, COMMON_TYPES) : []), [table]);
  const empty = query.trim() === '';
  const nothing = !empty && result !== null && result.matches.length === 0;

  let label = 'Types';
  if (result?.query.kind === 'extension') label = `Types for .${result.query.extension}`;
  else if (result?.query.kind === 'type') label = 'Type';

  return (
    <Screen>
      <Section
        title="Search"
        footer={
          nothing ? (
            <SectionFooter>No media types match “{query.trim()}”.</SectionFooter>
          ) : (
            <SectionFooter>An extension such as .webp, a type such as image/webp or a part of one such as font/ or +json.</SectionFooter>
          )
        }>
        <TextInput
          {...literalTextInput}
          accessibilityLabel="Search media types"
          value={query}
          onChangeText={setQuery}
          placeholder="Extension or media type"
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="search"
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {!table ? <SectionFooter>Reading the media types{'…'}</SectionFooter> : null}

      {table && !empty && result
        ? resultSections(result.matches, label).map((section, index, all) => (
            <Section
              key={section.title}
              title={section.title}
              footer={
                index === all.length - 1 && result.more > 0
                  ? `${result.more.toLocaleString('en-US')} more. Type more to narrow the search.`
                  : undefined
              }>
              {section.matches.map((match) => (
                <TypeRow
                  key={match.type}
                  entry={match}
                  note={
                    match.kind === 'extension' && result.query.kind === 'extension'
                      ? match.usual
                        ? `Usual type for .${result.query.extension}`
                        : `Also used for .${result.query.extension}`
                      : undefined
                  }
                  copy={copier}
                />
              ))}
            </Section>
          ))
        : null}

      {table && empty ? <FileSection table={table} copy={copier} /> : null}

      {table && empty
        ? common.map((group) => (
            <Section key={group.title} title={`Common: ${group.title}`}>
              {group.types.map((entry) => (
                <TypeRow key={entry.type} entry={entry} copy={copier} />
              ))}
            </Section>
          ))
        : null}

      {table && !nothing ? (
        <SectionFooter>
          Tap a type to copy it, or an extension to copy that. Registered types from the IANA Media Types registry,
          updated {table.ianaUpdated}; extensions and common unregistered types from mime-db (commit{' '}
          {table.mimeDbCommit}); both downloaded {table.date}.
        </SectionFooter>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    fontSize: 17,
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
  rowText: {
    flex: 1,
    gap: 3,
  },
  type: {
    fontFamily: monoFont,
    fontSize: 15,
    fontWeight: '600',
  },
  description: {
    fontSize: 15,
    lineHeight: 20,
  },
  status: {
    fontSize: 13,
    lineHeight: 18,
  },
  extensions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  chipIcon: {
    width: 11,
    height: 11,
  },
  chipText: {
    fontFamily: monoFont,
    fontSize: 13,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.5,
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
  // Lined up with the values of the copyable rows beside it, which end before a copy icon.
  plainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 46,
    paddingVertical: 6,
  },
  plainLabel: {
    fontSize: 16,
  },
  plainValue: {
    flex: 1,
    fontSize: 16,
    textAlign: 'right',
  },
  buttonRow: {
    flexDirection: 'row',
    padding: 12,
  },
});
