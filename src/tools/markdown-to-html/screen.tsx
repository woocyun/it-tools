import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, useColorScheme, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { preview } from '@/json/preview';
import { monoFont, useTheme } from '@/theme';

import { defaultOptions, markdownToHtml, type MarkdownOptions } from './markdown-to-html';
import { previewDocument } from './preview-document';

type OutputView = 'html' | 'preview';

const VIEWS = [
  { value: 'html', label: 'HTML' },
  { value: 'preview', label: 'Preview' },
] as const;

/** Text shorter than this is converted as it is typed; longer text after a pause. */
const INSTANT_LENGTH = 10_000;
const PAUSE_MS = 300;

/** `value`, once it has stopped changing for `delayMs`. */
function useSettledValue<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/**
 * Allows only the page the preview is given. Links, forms, redirects and frames are all
 * refused, so nothing is loaded and nothing is opened in another app.
 */
function onlyThePreviewPage(request: WebViewNavigation): boolean {
  return request.url === 'about:blank' && request.navigationType === 'other';
}

export function MarkdownToHtmlScreen() {
  const colors = useTheme();
  const dark = useColorScheme() === 'dark';
  const [options, setOptions] = useState<MarkdownOptions>(defaultOptions);
  const [input, setInput] = useState('');
  const [view, setView] = useState<OutputView>('html');
  const { copiedKey, copy } = useCopy();

  const settled = useSettledValue(input, input.length < INSTANT_LENGTH ? 0 : PAUSE_MS);
  // Clearing takes effect at once.
  const markdown = input === '' ? '' : settled;
  const result = useMemo(() => (markdown === '' ? null : markdownToHtml(markdown, options)), [markdown, options]);
  const shown = result ? preview(result.html) : '';
  const page = useMemo(
    () =>
      result && view === 'preview'
        ? previewDocument(
            result.body,
            {
              text: colors.text,
              textSecondary: colors.textSecondary,
              background: colors.card,
              separator: colors.separator,
              accent: colors.accent,
              code: colors.background,
            },
            dark,
          )
        : null,
    [result, view, colors, dark],
  );

  function set<K extends keyof MarkdownOptions>(key: K) {
    return (value: MarkdownOptions[K]) => setOptions((current) => ({ ...current, [key]: value }));
  }

  return (
    <Screen>
      <Section title="GitHub extensions" footer="Tables, ~~strikethrough~~, - [ ] task lists and bare links such as www.example.com. Without them the Markdown is read as plain CommonMark.">
        <SwitchRow label="Tables" value={options.tables} onChange={set('tables')} />
        <SwitchRow label="Strikethrough" value={options.strikethrough} onChange={set('strikethrough')} />
        <SwitchRow label="Task lists" value={options.taskLists} onChange={set('taskLists')} />
        <SwitchRow label="Autolinks" value={options.autolinks} onChange={set('autolinks')} />
      </Section>

      <Section
        title="Output"
        footer={
          options.rawHtml
            ? 'HTML in the Markdown is kept as it is. The preview still runs no scripts and loads nothing from the internet.'
            : 'HTML in the Markdown is escaped, so it shows as text.'
        }>
        <SwitchRow label="Allow raw HTML" value={options.rawHtml} onChange={set('rawHtml')} />
        <SwitchRow label="Full HTML document" value={options.fullDocument} onChange={set('fullDocument')} />
        <OptionRow label="Show">
          <SegmentedControl label="Show" options={VIEWS} value={view} onChange={setView} />
        </OptionRow>
      </Section>

      <Section title="Markdown">
        <TextInput
          accessibilityLabel="Markdown to convert"
          value={input}
          onChangeText={setInput}
          placeholder="Type or paste Markdown"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      <View style={styles.actions}>
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
        <Button
          title={copiedKey === 'output' ? 'Copied' : 'Copy HTML'}
          disabled={!result}
          onPress={() => result && copy('output', result.html)}
        />
      </View>

      {result ? (
        view === 'html' ? (
          <Section footer={shown === result.html ? undefined : 'Only the start is shown. Copying takes all of it.'}>
            <ValueRow value={shown} copied={copiedKey === 'output'} onCopy={() => copy('output', result.html)} />
          </Section>
        ) : (
          <Section footer="Links do not open. Images show only when written as data: URLs.">
            <WebView
              accessibilityLabel="Preview"
              source={{ html: page ?? '' }}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={onlyThePreviewPage}
              javaScriptEnabled={false}
              allowsLinkPreview={false}
              dataDetectorTypes="none"
              incognito
              cacheEnabled={false}
              fraudulentWebsiteWarningEnabled={false}
              allowsBackForwardNavigationGestures={false}
              mediaPlaybackRequiresUserAction
              style={[styles.preview, { backgroundColor: colors.card }]}
            />
          </Section>
        )
      ) : null}
    </Screen>
  );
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
  preview: {
    height: 420,
  },
});
