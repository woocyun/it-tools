import { useDeferredValue, useMemo, useState } from 'react';
import { ActionSheetIOS, StyleSheet, TextInput, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';

import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import { DEVICE_TYPE_LABELS, parseUserAgent, SAMPLES, type UserAgent } from './user-agent';

const NOT_STATED = 'Not stated';

/** An empty page, given inline, so the web view loads nothing from the network. */
const BLANK_PAGE = '<!DOCTYPE html><title></title>';
const SEND_USER_AGENT = 'window.ReactNativeWebView.postMessage(navigator.userAgent); true;';

function onlyTheBlankPage(request: WebViewNavigation): boolean {
  return request.url === 'about:blank';
}

type Field = { key: string; label: string; value: string | null };

function sections(result: UserAgent): { title: string; fields: Field[] }[] {
  return [
    {
      title: 'Browser',
      fields: [
        { key: 'browser', label: 'Name', value: result.browser?.name ?? null },
        { key: 'browser-version', label: 'Version', value: result.browser?.version ?? null },
      ],
    },
    {
      title: 'Engine',
      fields: [
        { key: 'engine', label: 'Name', value: result.engine?.name ?? null },
        { key: 'engine-version', label: 'Version', value: result.engine?.version ?? null },
      ],
    },
    {
      title: 'Operating system',
      fields: [
        { key: 'os', label: 'Name', value: result.os?.name ?? null },
        { key: 'os-version', label: 'Version', value: result.os?.version ?? null },
      ],
    },
    {
      title: 'Device',
      fields: [
        { key: 'type', label: 'Type', value: result.device.type ? DEVICE_TYPE_LABELS[result.device.type] : null },
        { key: 'vendor', label: 'Vendor', value: result.device.vendor },
        { key: 'model', label: 'Model', value: result.device.model },
      ],
    },
    {
      title: 'CPU',
      fields: [{ key: 'cpu', label: 'Architecture', value: result.cpu }],
    },
  ];
}

export function UserAgentParserScreen() {
  const colors = useTheme();
  const [input, setInput] = useState('');
  const [askingWebView, setAskingWebView] = useState(false);
  const { copiedKey, copy } = useCopy();

  const text = useDeferredValue(input);
  const result = useMemo(() => parseUserAgent(text), [text]);

  function pickSample() {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: 'Sample strings',
        options: [...SAMPLES.map((sample) => sample.label), 'Cancel'],
        cancelButtonIndex: SAMPLES.length,
      },
      (index) => {
        const sample = SAMPLES[index];
        if (sample) setInput(sample.value);
      },
    );
  }

  function onWebViewMessage(event: WebViewMessageEvent) {
    setInput(event.nativeEvent.data);
    setAskingWebView(false);
  }

  return (
    <Screen>
      <Section title="User-Agent">
        <TextInput
          accessibilityLabel="User-Agent string to parse"
          value={input}
          onChangeText={setInput}
          placeholder="Paste a User-Agent string"
          placeholderTextColor={colors.textSecondary}
          multiline
          {...literalTextInput}
          style={[styles.input, { color: colors.text }]}
        />
      </Section>

      {result && !result.recognised ? (
        <SectionFooter danger>Nothing in this string looks like a known browser, system, device or bot.</SectionFooter>
      ) : null}

      <View style={styles.actions}>
        <Button title="Try a sample" onPress={pickSample} />
        <Button variant="secondary" title="Clear" disabled={input === ''} onPress={() => setInput('')} />
      </View>
      <View style={styles.actions}>
        <Button
          variant="secondary"
          title="Use this app's web view"
          disabled={askingWebView}
          onPress={() => setAskingWebView(true)}
        />
      </View>

      {askingWebView ? (
        <WebView
          source={{ html: BLANK_PAGE }}
          originWhitelist={['about:*']}
          onShouldStartLoadWithRequest={onlyTheBlankPage}
          injectedJavaScript={SEND_USER_AGENT}
          onMessage={onWebViewMessage}
          onError={() => setAskingWebView(false)}
          incognito
          cacheEnabled={false}
          style={styles.hidden}
        />
      ) : null}

      {result?.recognised
        ? sections(result).map(({ title, fields }) => (
            <Section key={title} title={title}>
              {fields.map(({ key, label, value }) => (
                <ValueRow
                  key={key}
                  label={label}
                  value={value ?? NOT_STATED}
                  copied={copiedKey === key}
                  onCopy={() => copy(key, value ?? NOT_STATED)}
                />
              ))}
            </Section>
          ))
        : null}

      {result?.recognised && result.notes.length > 0 ? (
        <Section title="Notes">
          {result.notes.map((note) => (
            <ListRow key={note} icon="info.circle" iconTone="neutral" title={note} />
          ))}
        </Section>
      ) : null}

      <Section title="About User-Agent strings">
        <ListRow
          title="Self-reported"
          subtitle="Browsers, apps and bots write their own string, so anything can claim to be anything."
        />
        <ListRow
          title="iPads say they are Macs"
          subtitle="iPadOS Safari asks for desktop websites by default and then sends the same string as Safari on macOS."
        />
        <ListRow
          title="Frozen and reduced"
          subtitle="Browsers freeze or zero parts of the string (User-Agent reduction) and give details through Client Hints instead, so versions may be approximate."
        />
      </Section>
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
  hidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
