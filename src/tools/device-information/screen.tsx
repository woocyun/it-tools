import * as Application from 'expo-application';
import { BatteryState, useBatteryLevel, useBatteryState, useLowPowerMode } from 'expo-battery';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { useCalendars, useLocales } from 'expo-localization';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';

import {
  type BatteryCharge,
  buildSections,
  type DeviceKind,
  type DeviceSnapshot,
  type HermesProperties,
  hermesVersion,
  summaryText,
} from './device-information';

const APP_NAME = Constants.expoConfig?.name ?? 'IT Tools';

/** An empty page, given inline, so the web view loads nothing from the network. */
const BLANK_PAGE = '<!DOCTYPE html><title></title>';
const SEND_USER_AGENT = 'window.ReactNativeWebView.postMessage(navigator.userAgent); true;';

function onlyTheBlankPage(request: WebViewNavigation): boolean {
  return request.url === 'about:blank';
}

const DEVICE_KINDS: Record<Device.DeviceType, DeviceKind> = {
  [Device.DeviceType.UNKNOWN]: 'unknown',
  [Device.DeviceType.PHONE]: 'phone',
  [Device.DeviceType.TABLET]: 'tablet',
  [Device.DeviceType.DESKTOP]: 'desktop',
  [Device.DeviceType.TV]: 'tv',
};

const BATTERY_CHARGES: Record<BatteryState, BatteryCharge> = {
  [BatteryState.UNKNOWN]: 'unknown',
  [BatteryState.UNPLUGGED]: 'unplugged',
  [BatteryState.CHARGING]: 'charging',
  [BatteryState.FULL]: 'full',
  [BatteryState.NOT_CHARGING]: 'not-charging',
};

/**
 * Fixed for the life of the app. The device name (`Device.deviceName`) is left out on
 * purpose: on iOS it is usually the owner's name.
 */
const DEVICE: DeviceSnapshot['device'] = {
  modelName: Device.modelName,
  modelId: Device.modelId,
  manufacturer: Device.manufacturer,
  kind: Device.deviceType === null ? null : DEVICE_KINDS[Device.deviceType],
  isPhysical: Device.isDevice,
  totalMemoryBytes: Device.totalMemory,
  cpuArchitectures: Device.supportedCpuArchitectures,
};

const SYSTEM: DeviceSnapshot['system'] = {
  osName: Device.osName,
  osVersion: Device.osVersion,
  osBuild: Device.osBuildId,
};

type HermesRuntime = { getRuntimeProperties?: () => HermesProperties };

function jsEngine(): Pick<DeviceSnapshot['app'], 'jsEngine' | 'jsEngineVersion'> {
  const hermes = (globalThis as { HermesInternal?: HermesRuntime | null }).HermesInternal;
  if (!hermes) return { jsEngine: 'JavaScriptCore', jsEngineVersion: null };
  return { jsEngine: 'Hermes', jsEngineVersion: hermesVersion(hermes.getRuntimeProperties?.() ?? {}) };
}

const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** In Expo Go the native version and build are Expo Go's own, so the app's version comes from its config. */
const APP: DeviceSnapshot['app'] = {
  version: Constants.expoConfig?.version ?? Application.nativeApplicationVersion,
  build: IN_EXPO_GO ? null : Application.nativeBuildVersion,
  runtime: IN_EXPO_GO ? 'expo-go' : 'app',
  expoGoVersion: IN_EXPO_GO ? Application.nativeApplicationVersion : null,
  expoSdk: Constants.expoConfig?.sdkVersion ?? null,
  ...jsEngine(),
};

type Accessibility = DeviceSnapshot['accessibility'];

/** The iOS accessibility events that report a setting as a single boolean. */
type SettingChangedEvent =
  | 'screenReaderChanged'
  | 'reduceMotionChanged'
  | 'reduceTransparencyChanged'
  | 'boldTextChanged'
  | 'darkerSystemColorsChanged'
  | 'grayscaleChanged'
  | 'invertColorsChanged';

const ACCESSIBILITY_SETTINGS: readonly {
  key: keyof Accessibility;
  read: () => Promise<boolean>;
  event: SettingChangedEvent;
}[] = [
  { key: 'screenReader', read: () => AccessibilityInfo.isScreenReaderEnabled(), event: 'screenReaderChanged' },
  { key: 'reduceMotion', read: () => AccessibilityInfo.isReduceMotionEnabled(), event: 'reduceMotionChanged' },
  {
    key: 'reduceTransparency',
    read: () => AccessibilityInfo.isReduceTransparencyEnabled(),
    event: 'reduceTransparencyChanged',
  },
  { key: 'boldText', read: () => AccessibilityInfo.isBoldTextEnabled(), event: 'boldTextChanged' },
  {
    key: 'increaseContrast',
    read: () => AccessibilityInfo.isDarkerSystemColorsEnabled(),
    event: 'darkerSystemColorsChanged',
  },
  { key: 'grayscale', read: () => AccessibilityInfo.isGrayscaleEnabled(), event: 'grayscaleChanged' },
  { key: 'classicInvert', read: () => AccessibilityInfo.isInvertColorsEnabled(), event: 'invertColorsChanged' },
];

const UNKNOWN_ACCESSIBILITY: Accessibility = {
  screenReader: null,
  reduceMotion: null,
  reduceTransparency: null,
  boldText: null,
  increaseContrast: null,
  grayscale: null,
  classicInvert: null,
};

/** The accessibility settings React Native can read, kept up to date as they change. */
function useAccessibility(): Accessibility {
  const [settings, setSettings] = useState(UNKNOWN_ACCESSIBILITY);
  useEffect(() => {
    let mounted = true;
    const update = (key: keyof Accessibility) => (value: boolean) => {
      if (mounted) setSettings((current) => ({ ...current, [key]: Boolean(value) }));
    };
    const subscriptions = ACCESSIBILITY_SETTINGS.map(({ key, read, event }) => {
      read().then(update(key), () => {});
      return AccessibilityInfo.addEventListener(event, update(key));
    });
    return () => {
      mounted = false;
      for (const subscription of subscriptions) subscription.remove();
    };
  }, []);
  return settings;
}

/** The current UTC offset, read again whenever the app comes back to the foreground. */
function useUtcOffsetMinutes(): number {
  const [offset, setOffset] = useState(() => -new Date().getTimezoneOffset());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setOffset(-new Date().getTimezoneOffset());
    });
    return () => subscription.remove();
  }, []);
  return offset;
}

export function DeviceInformationScreen() {
  const { width, height, scale, fontScale } = useWindowDimensions();
  // The insets the screen's own view sees include the tab bar, so the window's are preferred.
  // The app is portrait only, so they do not change while it runs.
  const viewInsets = useSafeAreaInsets();
  const insets = initialWindowMetrics?.insets ?? viewInsets;
  const colorScheme = useColorScheme();
  const locales = useLocales();
  const [calendar] = useCalendars();
  const accessibility = useAccessibility();
  const batteryLevel = useBatteryLevel();
  const batteryState = useBatteryState();
  const lowPowerMode = useLowPowerMode();
  const utcOffsetMinutes = useUtcOffsetMinutes();
  const [userAgent, setUserAgent] = useState<string | null>(null);
  const { copiedKey, copy } = useCopy();

  const [locale] = locales;
  const snapshot: DeviceSnapshot = {
    device: DEVICE,
    system: SYSTEM,
    screen: {
      width,
      height,
      scale,
      fontScale,
      insets,
      colorScheme: colorScheme === 'dark' || colorScheme === 'light' ? colorScheme : null,
    },
    locale: {
      languages: locales.map((entry) => entry.languageTag),
      region: locale.regionCode,
      calendar: calendar.calendar,
      firstWeekday: calendar.firstWeekday,
      timeZone: calendar.timeZone,
      utcOffsetMinutes,
      uses24HourClock: calendar.uses24hourClock,
      measurementSystem: locale.measurementSystem,
      temperatureUnit: locale.temperatureUnit,
      decimalSeparator: locale.decimalSeparator,
      groupingSeparator: locale.digitGroupingSeparator,
      currencyCode: locale.currencyCode,
      currencySymbol: locale.currencySymbol,
      textDirection: locale.textDirection,
    },
    app: APP,
    accessibility,
    battery: {
      level: batteryLevel,
      state: BATTERY_CHARGES[batteryState] ?? null,
      lowPowerMode,
    },
    userAgent,
  };
  const sections = buildSections(snapshot);

  function onWebViewMessage(event: WebViewMessageEvent) {
    setUserAgent(event.nativeEvent.data);
  }

  return (
    <Screen>
      <View style={styles.top}>
        <Button
          title={copiedKey === 'all' ? 'Copied' : 'Copy all'}
          onPress={() => copy('all', summaryText(APP_NAME, sections))}
        />
        <SectionFooter>
          Read on this device only: nothing is collected or sent. Nothing that identifies you or this device is read,
          such as its name or an advertising or vendor ID. Tap a value to copy it, or copy everything as text for a bug
          report.
        </SectionFooter>
      </View>

      {userAgent === null ? (
        <WebView
          source={{ html: BLANK_PAGE }}
          originWhitelist={['about:*']}
          onShouldStartLoadWithRequest={onlyTheBlankPage}
          injectedJavaScript={SEND_USER_AGENT}
          onMessage={onWebViewMessage}
          onError={() => setUserAgent('')}
          incognito
          cacheEnabled={false}
          style={styles.hidden}
        />
      ) : null}

      {sections.map(({ title, rows, footer }) => (
        <Section key={title} title={title} footer={footer}>
          {rows.map(({ key, label, value, long }) => (
            <ValueRow
              key={key}
              label={label}
              value={value}
              layout={long ? 'stacked' : 'inline'}
              copied={copiedKey === key}
              onCopy={() => copy(key, value)}
            />
          ))}
        </Section>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    gap: 8,
  },
  hidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
