import { useDeferredValue, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { readCsv } from '@/csv/read';
import type { Delimiter, LineEnding } from '@/csv/write';
import { parseJson } from '@/json/parse';
import { preview } from '@/json/preview';
import { printJson } from '@/json/print';
import { monoFont, useTheme, type ThemeColors } from '@/theme';

import { rowsToJson } from './csv-to-json';
import { jsonToTable, tableToCsv, type Table, type TableOptions } from './json-to-csv';

type Direction = 'json' | 'csv';

const DIRECTIONS = [
  { value: 'json', label: 'JSON to CSV' },
  { value: 'csv', label: 'CSV to JSON' },
] as const;

const DELIMITERS = [
  { value: ',', label: 'Comma' },
  { value: ';', label: 'Semicolon' },
  { value: '\t', label: 'Tab' },
] as const;

const LINE_ENDINGS = [
  { value: '\r\n', label: 'CRLF' },
  { value: '\n', label: 'LF' },
] as const;

const NESTED = [
  { value: 'flatten', label: 'Flatten' },
  { value: 'json', label: 'JSON text' },
] as const;

/** Rows and columns in the preview table. The CSV itself has all of them. */
const PREVIEW_ROWS = 5;
const PREVIEW_COLUMNS = 12;

export function JsonToCsvScreen() {
  const colors = useTheme();
  const [direction, setDirection] = useState<Direction>('json');
  const [delimiter, setDelimiter] = useState<Delimiter>(',');
  const [lineEnding, setLineEnding] = useState<LineEnding>('\r\n');
  const [withHeader, setWithHeader] = useState(true);
  const [nested, setNested] = useState<TableOptions['nested']>('flatten');
  const [nullAsEmpty, setNullAsEmpty] = useState(true);
  const [escapeFormulas, setEscapeFormulas] = useState(false);
  const [detectTypes, setDetectTypes] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [csvInput, setCsvInput] = useState('');
  const { copiedKey, copy } = useCopy();

  const input = direction === 'json' ? jsonInput : csvInput;
  const setInput = direction === 'json' ? setJsonInput : setCsvInput;

  // Typing into a long text does not wait for each keystroke to be converted.
  const jsonText = useDeferredValue(jsonInput);
  const csvText = useDeferredValue(csvInput);

  const toCsv = useMemo(() => {
    const parsed = parseJson(jsonText);
    if (!parsed.ok) {
      const { line, column, message } = parsed.error;
      return { ok: false as const, message: `Line ${line}, column ${column}: ${message}` };
    }
    if (parsed.node === null) return null;
    const result = jsonToTable(parsed.node, { nested, nullAsEmpty, escapeFormulas });
    if (!result.ok) return result;
    const { table } = result;
    const output = tableToCsv(table, withHeader, { delimiter, lineEnding });
    return { ok: true as const, table, output, shown: preview(output) };
  }, [jsonText, nested, nullAsEmpty, escapeFormulas, withHeader, delimiter, lineEnding]);

  const toJson = useMemo(() => {
    if (csvText === '') return null;
    const read = readCsv(csvText, delimiter);
    if (!read.ok) {
      const { line, column, message } = read.error;
      return { ok: false as const, message: `Line ${line}, column ${column}: ${message}` };
    }
    const result = rowsToJson(read.rows, { detectTypes });
    const output = printJson(result.node, { indent: '2', sortKeys: false });
    if (output === null) return { ok: false as const, message: 'This CSV is too long to write as indented JSON.' };
    return { ok: true as const, result, output, shown: preview(output) };
  }, [csvText, delimiter, detectTypes]);

  const converted = direction === 'json' ? toCsv : toJson;
  const output = converted?.ok ? converted : null;

  return (
    <Screen>
      <Section title="Options">
        <OptionRow label="Convert">
          <SegmentedControl label="Convert" options={DIRECTIONS} value={direction} onChange={setDirection} />
        </OptionRow>
        <OptionRow label="Delimiter">
          <SegmentedControl label="Delimiter" options={DELIMITERS} value={delimiter} onChange={setDelimiter} />
        </OptionRow>
        {direction === 'json' ? (
          <>
            <OptionRow label="Line endings">
              <SegmentedControl label="Line endings" options={LINE_ENDINGS} value={lineEnding} onChange={setLineEnding} />
            </OptionRow>
            <OptionRow label="Nested objects">
              <SegmentedControl label="Nested objects" options={NESTED} value={nested} onChange={setNested} />
            </OptionRow>
            <SwitchRow label="Header row" value={withHeader} onChange={setWithHeader} />
            <SwitchRow label="Null as empty cell" value={nullAsEmpty} onChange={setNullAsEmpty} />
            <SwitchRow label="Escape formulas" value={escapeFormulas} onChange={setEscapeFormulas} />
          </>
        ) : (
          <SwitchRow label="Detect numbers and true/false" value={detectTypes} onChange={setDetectTypes} />
        )}
      </Section>

      <Section
        title={direction === 'json' ? 'JSON' : 'CSV'}
        footer={
          direction === 'json'
            ? 'An array of objects, a single object, or an array of arrays.'
            : 'The first row holds the names of the columns.'
        }>
        <TextInput
          accessibilityLabel={direction === 'json' ? 'JSON to convert' : 'CSV to convert'}
          value={input}
          onChangeText={setInput}
          placeholder={direction === 'json' ? 'Type or paste JSON' : 'Type or paste CSV'}
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {converted && !converted.ok ? <SectionFooter danger>{converted.message}</SectionFooter> : null}
      {direction === 'json' && toCsv?.ok ? <CsvNotes table={toCsv.table} escaped={escapeFormulas} /> : null}
      {direction === 'csv' && toJson?.ok ? <JsonNotes {...toJson.result} /> : null}

      {/* Above the result, which can be many screens long. */}
      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : direction === 'json' ? 'Copy CSV' : 'Copy JSON'}
          disabled={!output}
          onPress={() => output && copy('output', output.output)}
        />
      </View>

      {direction === 'json' && toCsv?.ok && toCsv.table.rows.length > 0 ? (
        <Section
          title="Preview"
          footer={previewFooter(toCsv.table.rows.length, (toCsv.table.header ?? toCsv.table.rows[0]).length)}>
          <PreviewTable
            header={withHeader ? toCsv.table.header : null}
            rows={toCsv.table.rows.slice(0, PREVIEW_ROWS)}
            colors={colors}
          />
        </Section>
      ) : null}

      {output ? (
        <Section
          title={direction === 'json' ? 'CSV' : 'JSON'}
          footer={output.shown === output.output ? undefined : 'Only the start is shown. Copying takes all of it.'}>
          <ValueRow value={output.shown} copied={copiedKey === 'output'} onCopy={() => copy('output', output.output)} />
        </Section>
      ) : null}
    </Screen>
  );
}

function CsvNotes({ table, escaped }: { table: Table; escaped: boolean }) {
  const columns = (table.header ?? table.rows[0] ?? []).length;
  const notes = [`${count(table.rows.length, 'row')}, ${count(columns, 'column')}.`];
  if (table.header === null) notes.push('Arrays have no column names, so their rows are written as given.');
  if (table.formulaCells > 0) {
    const cells = count(table.formulaCells, 'text cell');
    notes.push(
      escaped
        ? `${cells} started with =, +, - or @ and now ${table.formulaCells === 1 ? 'has' : 'have'} a ' in front, so spreadsheets show ${table.formulaCells === 1 ? 'it' : 'them'} as text.`
        : `${cells} ${table.formulaCells === 1 ? 'starts' : 'start'} with =, +, - or @, which spreadsheets may run as a formula. Turn on Escape formulas to put a ' in front.`,
    );
  }
  if (table.rowsWithClashes > 0) {
    notes.push(
      `In ${count(table.rowsWithClashes, 'row')}, two values went to the same column; the last one is kept.`,
    );
  }
  return <SectionFooter>{notes.join('\n')}</SectionFooter>;
}

function JsonNotes({ rows, columns, repeatedNames, unevenRows }: ReturnType<typeof rowsToJson>) {
  const notes = [`${count(rows, 'row')}, ${count(columns, 'column')}.`];
  if (repeatedNames.length > 0) {
    notes.push(`Repeated column names: ${repeatedNames.map((name) => `"${name}"`).join(', ')}. Each copy is its own key.`);
  }
  if (unevenRows > 0) {
    notes.push(
      `${count(unevenRows, 'row')} ${unevenRows === 1 ? 'has' : 'have'} a different number of fields than the first; missing ones are empty and extra ones are left out.`,
    );
  }
  return <SectionFooter>{notes.join('\n')}</SectionFooter>;
}

function previewFooter(rows: number, columns: number): string | undefined {
  const parts: string[] = [];
  if (rows > PREVIEW_ROWS) parts.push(`the first ${PREVIEW_ROWS} of ${rows} rows`);
  if (columns > PREVIEW_COLUMNS) parts.push(`the first ${PREVIEW_COLUMNS} of ${columns} columns`);
  if (parts.length === 0) return undefined;
  return `Showing ${parts.join(' and ')}.`;
}

function PreviewTable({ header, rows, colors }: { header: string[] | null; rows: string[][]; colors: ThemeColors }) {
  const columns = Math.min((header ?? rows[0]).length, PREVIEW_COLUMNS);
  const visible = [...(header ? [header] : []), ...rows].map((row) => row.slice(0, columns).map(oneLine));
  const widths = Array.from({ length: columns }, (_, column) => {
    const longest = visible.reduce((most, row) => Math.max(most, row[column].length), 0);
    return Math.min(Math.max(longest, 3) * 8 + 16, 168);
  });
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.table}>
      <View>
        {visible.map((row, index) => (
          <View
            key={index}
            style={[
              styles.tableRow,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
            ]}>
            {row.map((cell, column) => (
              <Text
                key={column}
                numberOfLines={1}
                style={[
                  styles.cell,
                  { width: widths[column], color: header && index === 0 ? colors.textSecondary : colors.text },
                  header && index === 0 ? styles.headerCell : null,
                ]}>
                {cell}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/** A cell's line breaks and tabs as visible marks, so that every row stays one line high. */
function oneLine(cell: string): string {
  return cell.replace(/\r\n|\r|\n/g, ' \\n ').replace(/\t/g, ' \\t ');
}

function count(n: number, noun: string): string {
  return `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`;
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
  table: {
    paddingHorizontal: 6,
  },
  tableRow: {
    flexDirection: 'row',
  },
  cell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontFamily: monoFont,
    fontSize: 13,
  },
  headerCell: {
    fontWeight: '600',
  },
});
