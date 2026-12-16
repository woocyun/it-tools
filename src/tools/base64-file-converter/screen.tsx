import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Share, StyleSheet, TextInput, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { literalTextInput } from '@/components/literal-text-input';
import { useLargeText } from '@/components/large-text';
import { OptionRow, stackedField } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { detectFileType, isPreviewableImage, typeFromMime, type DetectedType } from '@/file-type/detect';
import { monoFont, useTheme } from '@/theme';

import {
  LONG_INPUT_CHARACTERS,
  MAX_FILE_BYTES,
  MAX_FILE_LABEL,
  dataUri,
  decodeInput,
  fileNameFor,
  formatBase64,
  formatCount,
  formatFileSize,
  headerBytes,
  previewText,
  typeSourceNote,
  type DecodedType,
} from './base64-file';

type Mode = 'encode' | 'decode';

const MODES = [
  { value: 'encode', label: 'File to Base64' },
  { value: 'decode', label: 'Base64 to file' },
] as const;

const PRIVACY_NOTE = `Files are read on this device only, never uploaded, and not kept afterwards. Up to ${MAX_FILE_LABEL}.`;

/** Where decoded files are written for the share sheet. Emptied after each share and when the screen opens. */
function shareFolder() {
  return new Directory(Paths.cache, 'base64-file-converter');
}

function removeShareFolder() {
  try {
    const folder = shareFolder();
    if (folder.exists) folder.delete();
  } catch {
    // The folder is in the app's cache, which iOS also clears.
  }
}

/**
 * Deletes the picked file. The picker imports a copy into the app's temporary folder (and is told not to make a second
 * one in the cache), so this removes the only copy the app holds; the original stays in Files.
 */
function discard(file: File) {
  try {
    if (file.exists) file.delete();
  } catch {
    // The copy is in the app's temporary folder, which iOS also clears.
  }
}

function typeLabel(type: DecodedType): string {
  return type.name === type.mime ? type.mime : `${type.name} (${type.mime})`;
}

export function Base64FileConverterScreen() {
  const [mode, setMode] = useState<Mode>('encode');

  useEffect(() => {
    removeShareFolder();
    return removeShareFolder;
  }, []);

  return (
    <Screen>
      <Section>
        <OptionRow label="Mode">
          <SegmentedControl label="Mode" options={MODES} value={mode} onChange={setMode} />
        </OptionRow>
      </Section>
      {/* Both stay mounted so switching modes keeps each side's file and text. */}
      <View style={[styles.mode, mode !== 'encode' && styles.hidden]}>
        <EncodeSide />
      </View>
      <View style={[styles.mode, mode !== 'decode' && styles.hidden]}>
        <DecodeSide />
      </View>
    </Screen>
  );
}

type EncodeState =
  | { kind: 'idle' }
  | { kind: 'reading'; name: string }
  | { kind: 'error'; name: string | null; message: string }
  | { kind: 'done'; name: string; size: number; type: DetectedType; base64: string };

/** Long enough for the busy state to be drawn before the work starts. */
const frame = () => new Promise<void>((resolve) => setTimeout(resolve, 16));

function EncodeSide() {
  const colors = useTheme();
  const [state, setState] = useState<EncodeState>({ kind: 'idle' });
  const [urlSafe, setUrlSafe] = useState(false);
  const [lineBreaks, setLineBreaks] = useState(false);
  const { copiedKey, copy } = useCopy();
  // Each read gets a number; a result is shown only if it is still the latest and the screen is still open.
  const latest = useRef(0);

  useEffect(() => {
    const runs = latest;
    return () => {
      runs.current++;
    };
  }, []);

  async function choose() {
    const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: false, multiple: false });
    if (picked.canceled || picked.assets.length === 0) return;
    const asset = picked.assets[0];
    const run = ++latest.current;
    const file = new File(asset.uri);
    try {
      const size = asset.size ?? file.size;
      if (size > MAX_FILE_BYTES) {
        setState({
          kind: 'error',
          name: asset.name,
          message: `This file is ${formatFileSize(size)}. The largest file this tool reads is ${MAX_FILE_LABEL}.`,
        });
        return;
      }
      setState({ kind: 'reading', name: asset.name });
      await frame();
      const base64 = await file.base64();
      discard(file);
      if (run !== latest.current) return;
      let type = detectFileType(headerBytes(base64), asset.name);
      if (type.source === 'unknown' && asset.mimeType) {
        const known = typeFromMime(asset.mimeType);
        if (known) type = { ...known, source: 'extension' };
      }
      setState({ kind: 'done', name: asset.name, size, type, base64 });
    } catch (error) {
      if (run !== latest.current) return;
      setState({
        kind: 'error',
        name: asset.name,
        message: `The file could not be read: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      discard(file);
    }
  }

  const done = state.kind === 'done' ? state : null;
  const base64 = useMemo(() => (done ? formatBase64(done.base64, { urlSafe, lineBreaks }) : ''), [done, urlSafe, lineBreaks]);
  const uri = useMemo(() => (done ? dataUri(done.type.mime, done.base64) : ''), [done]);
  const shownBase64 = previewText(base64);
  const shownUri = previewText(uri);
  const reading = state.kind === 'reading';

  return (
    <>
      <Section title="File" footer={PRIVACY_NOTE}>
        <ListRow
          icon="doc"
          iconTone="neutral"
          title={state.kind === 'idle' ? 'No file chosen' : (state.name ?? 'File')}
          subtitle={
            done
              ? `${formatFileSize(done.size)}, ${done.type.name}`
              : reading
                ? 'Reading…'
                : state.kind === 'idle'
                  ? 'Pick any file from Files'
                  : undefined
          }
          trailing={reading ? <ActivityIndicator color={colors.textSecondary} /> : undefined}
        />
        {done ? <ValueRow label="Type" layout="stacked" value={done.type.mime} note={typeSourceNote(done.type.source)} copied={copiedKey === 'mime'} onCopy={() => copy('mime', done.type.mime)} /> : null}
      </Section>

      <ButtonRow>
        <Button title={state.kind === 'idle' ? 'Choose file' : 'Choose another file'} disabled={reading} onPress={choose} />
      </ButtonRow>

      {state.kind === 'error' ? <SectionFooter danger>{state.message}</SectionFooter> : null}

      <Section title="Options">
        <SwitchRow label="URL-safe alphabet" value={urlSafe} onChange={setUrlSafe} />
        <SwitchRow label="Line breaks every 76" value={lineBreaks} onChange={setLineBreaks} />
      </Section>

      {done ? (
        <>
          <Section
            title="Base64"
            footer={lengthNote(base64.length, shownBase64.truncated, urlSafe ? 'Uses - and _ in place of + and /, with no = padding.' : undefined)}>
            <ValueRow value={shownBase64.text} copied={copiedKey === 'base64'} onCopy={() => copy('base64', base64)} />
          </Section>
          <Section
            title="Data URI"
            footer={lengthNote(uri.length, shownUri.truncated, 'Always in the standard alphabet, on one line.')}>
            <ValueRow value={shownUri.text} copied={copiedKey === 'uri'} onCopy={() => copy('uri', uri)} />
          </Section>
        </>
      ) : null}
    </>
  );
}

function lengthNote(length: number, truncated: boolean, extra?: string): string {
  const count = `${formatCount(length)} character${length === 1 ? '' : 's'}.`;
  const shown = truncated ? ' Only the start is shown; tap to copy all of it.' : '';
  return [count + shown, extra].filter(Boolean).join(' ');
}

type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: string };

function DecodeSide() {
  const colors = useTheme();
  const largeText = useLargeText();
  const [input, setInput] = useState('');
  // Very long pasted text is kept here instead of in the field, which slows down with it.
  const [held, setHeld] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });
  const { copiedKey, copy } = useCopy();

  const source = held ?? input;
  const result = useMemo(() => (source.trim() === '' ? null : decodeInput(source)), [source]);
  const decoded = result?.ok ? result.file : null;
  const tooLarge = decoded !== null && decoded.size > MAX_FILE_BYTES;
  const preview = decoded && !tooLarge && isPreviewableImage(decoded.type.mime) ? dataUri(decoded.type.mime, decoded.base64) : null;
  const fileName = decoded ? fileNameFor(name.trim() === '' ? 'decoded' : name, decoded.type.extension) : '';

  function change(text: string) {
    setSave({ kind: 'idle' });
    if (text.length > LONG_INPUT_CHARACTERS) {
      setHeld(text);
      setInput('');
    } else {
      setInput(text);
    }
  }

  function clear() {
    setHeld(null);
    setInput('');
    setSave({ kind: 'idle' });
  }

  async function share() {
    if (!decoded || tooLarge) return;
    setSave({ kind: 'saving' });
    const folder = shareFolder();
    try {
      await frame();
      removeShareFolder();
      folder.create({ intermediates: true, idempotent: true });
      const file = new File(folder, fileName);
      file.create({ overwrite: true });
      await file.write(decoded.base64, { encoding: 'base64' });
      await Share.share({ url: file.uri });
      setSave({ kind: 'idle' });
    } catch (error) {
      setSave({ kind: 'error', message: `The file could not be saved: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      removeShareFolder();
    }
  }

  const heldPreview = held ? previewText(held, 300) : null;

  return (
    <>
      <Section title="Base64" footer="Base64 or a data: URI. Either alphabet, with or without padding. Spaces and line breaks are ignored.">
        {heldPreview && held ? (
          <ValueRow
            label={`Pasted text, ${formatCount(held.length)} characters`}
            layout="stacked"
            value={heldPreview.text}
            note="Too long to edit here; tap to copy it."
            copied={copiedKey === 'held'}
            onCopy={() => copy('held', held)}
          />
        ) : (
          <TextInput
            accessibilityLabel="Base64 to decode"
            value={input}
            onChangeText={change}
            placeholder="Paste Base64 or a data URI"
            placeholderTextColor={colors.textSecondary}
            multiline
            {...literalTextInput}
            style={[styles.input, { color: colors.text }]}
          />
        )}
      </Section>

      {result && !result.ok ? <SectionFooter danger>{result.error}</SectionFooter> : null}

      {decoded ? (
        <>
          <Section title="File" footer={tooLarge ? undefined : PRIVACY_NOTE}>
            <ValueRow label="Size" value={formatFileSize(decoded.size)} copied={copiedKey === 'size'} onCopy={() => copy('size', String(decoded.size))} />
            <ValueRow
              label="Type"
              layout="stacked"
              value={typeLabel(decoded.type)}
              note={typeSourceNote(decoded.type.source)}
              copied={copiedKey === 'type'}
              onCopy={() => copy('type', decoded.type.mime)}
            />
            {decoded.declaredMime && decoded.declaredMime !== decoded.type.mime ? (
              <ValueRow
                label="Declared type"
                layout="stacked"
                value={decoded.declaredMime}
                note="The data URI names a different type"
                copied={copiedKey === 'declared'}
                onCopy={() => copy('declared', decoded.declaredMime ?? '')}
              />
            ) : null}
            {preview ? (
              <View style={styles.preview}>
                <Image accessibilityLabel="Preview of the decoded image" source={{ uri: preview }} style={styles.image} resizeMode="contain" />
              </View>
            ) : null}
          </Section>

          {tooLarge ? (
            <SectionFooter danger>
              {`This file is ${formatFileSize(decoded.size)}. The largest file this tool saves is ${MAX_FILE_LABEL}.`}
            </SectionFooter>
          ) : (
            <Section title="Save" footer={`Saved as ${fileName}. The share sheet offers Save to Files and other apps.`}>
              <OptionRow label="Name">
                <TextInput
                  accessibilityLabel="File name"
                  value={name}
                  onChangeText={setName}
                  placeholder={`decoded.${decoded.type.extension}`}
                  placeholderTextColor={colors.textSecondary}
                  {...literalTextInput}
                  returnKeyType="done"
                  style={[styles.name, largeText && stackedField, { color: colors.text }]}
                />
              </OptionRow>
            </Section>
          )}
        </>
      ) : null}

      {save.kind === 'error' ? <SectionFooter danger>{save.message}</SectionFooter> : null}

      <ButtonRow>
        <Button variant="secondary" title="Clear" disabled={source === ''} onPress={clear} />
        <Button title="Save or share" disabled={!decoded || tooLarge || save.kind === 'saving'} onPress={share} />
      </ButtonRow>
    </>
  );
}

const styles = StyleSheet.create({
  mode: {
    gap: 22,
  },
  hidden: {
    display: 'none',
  },
  input: {
    minHeight: 104,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: monoFont,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  name: {
    flex: 1,
    minWidth: 120,
    paddingRight: 6,
    textAlign: 'right',
    fontSize: 16,
  },
  preview: {
    padding: 12,
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: 220,
  },
});
