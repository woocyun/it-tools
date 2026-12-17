/**
 * Turns what the app can read about the device and its settings into labelled rows and a
 * plain-text summary. The screen gathers the raw values; everything here is plain code so
 * it can be tested with fixed values.
 *
 * Nothing that identifies the person or the device is part of the snapshot: no device name
 * (on iOS usually the owner's name), no advertising or vendor identifier.
 */

export type DeviceKind = 'phone' | 'tablet' | 'desktop' | 'tv' | 'unknown';
export type BatteryCharge = 'unknown' | 'unplugged' | 'charging' | 'full' | 'not-charging';
export type Runtime = 'expo-go' | 'app' | null;

export type Insets = { top: number; right: number; bottom: number; left: number };

export type DeviceSnapshot = {
  device: {
    modelName: string | null;
    modelId: string | null;
    manufacturer: string | null;
    kind: DeviceKind | null;
    /** False in the iOS Simulator. */
    isPhysical: boolean;
    totalMemoryBytes: number | null;
    cpuArchitectures: readonly string[] | null;
  };
  system: {
    osName: string | null;
    osVersion: string | null;
    osBuild: string | null;
  };
  screen: {
    /** Screen size in points. */
    width: number;
    height: number;
    /** Pixels per point. */
    scale: number;
    /** The text size setting, as a multiple of the default size. */
    fontScale: number;
    insets: Insets;
    colorScheme: 'light' | 'dark' | null;
  };
  locale: {
    /** Preferred languages as BCP 47 tags, most preferred first. */
    languages: readonly string[];
    region: string | null;
    calendar: string | null;
    /** 1 is Sunday, 7 is Saturday. */
    firstWeekday: number | null;
    timeZone: string | null;
    /** Minutes ahead of UTC, now. */
    utcOffsetMinutes: number;
    uses24HourClock: boolean | null;
    measurementSystem: 'metric' | 'us' | 'uk' | null;
    temperatureUnit: 'celsius' | 'fahrenheit' | null;
    decimalSeparator: string | null;
    groupingSeparator: string | null;
    currencyCode: string | null;
    currencySymbol: string | null;
    textDirection: 'ltr' | 'rtl' | null;
  };
  app: {
    version: string | null;
    build: string | null;
    runtime: Runtime;
    /** The version of Expo Go, when running inside it. */
    expoGoVersion: string | null;
    expoSdk: string | null;
    jsEngine: string;
    jsEngineVersion: string | null;
  };
  accessibility: {
    screenReader: boolean | null;
    reduceMotion: boolean | null;
    reduceTransparency: boolean | null;
    boldText: boolean | null;
    increaseContrast: boolean | null;
    grayscale: boolean | null;
    classicInvert: boolean | null;
  };
  battery: {
    /** From 0 to 1, or null when it cannot be read (as in the simulator). */
    level: number | null;
    state: BatteryCharge | null;
    lowPowerMode: boolean | null;
  };
  /** The user agent of the app's web view, or null while it is being read. */
  userAgent: string | null;
};

export type InfoRow = {
  key: string;
  label: string;
  value: string;
  /** Long values, such as the user agent, put the label above the value. */
  long?: boolean;
};
/** A footer is a note shown under the section on screen; it is not part of the copied text. */
export type InfoSection = { title: string; rows: InfoRow[]; footer?: string };

export const NOT_AVAILABLE = 'Not available';

/** Since iOS 17 apps get the battery level rounded to 5 %, so it can differ from the status bar. */
export const BATTERY_ROUNDING_NOTE =
  'iOS rounds the battery level it gives to apps, so it can differ from the status bar by a few percent.';

const DEVICE_KIND_LABELS: Record<DeviceKind, string> = {
  phone: 'Phone',
  tablet: 'Tablet',
  desktop: 'Desktop',
  tv: 'TV',
  unknown: 'Unknown',
};

const BATTERY_LABELS: Record<BatteryCharge, string> = {
  unknown: 'Unknown',
  unplugged: 'On battery',
  charging: 'Charging',
  full: 'Full',
  'not-charging': 'Plugged in, not charging',
};

const MEASUREMENT_LABELS = { metric: 'Metric', us: 'US', uk: 'UK' } as const;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * The multiplier React Native reports on iOS for each step of the text size setting
 * (Settings > Display & Brightness > Text Size, and the larger accessibility sizes).
 */
const TEXT_SIZES: readonly { scale: number; name: string }[] = [
  { scale: 0.823, name: 'Extra small' },
  { scale: 0.882, name: 'Small' },
  { scale: 0.941, name: 'Medium' },
  { scale: 1, name: 'Large (default)' },
  { scale: 1.118, name: 'Extra large' },
  { scale: 1.235, name: 'Extra extra large' },
  { scale: 1.353, name: 'Extra extra extra large' },
  { scale: 1.786, name: 'Accessibility medium' },
  { scale: 2.143, name: 'Accessibility large' },
  { scale: 2.643, name: 'Accessibility extra large' },
  { scale: 3.143, name: 'Accessibility extra extra large' },
  { scale: 3.571, name: 'Accessibility extra extra extra large' },
];

/** The name of the iOS text size closest to a font scale. */
export function textSizeName(fontScale: number): string {
  let best = TEXT_SIZES[0];
  for (const size of TEXT_SIZES) {
    if (Math.abs(size.scale - fontScale) < Math.abs(best.scale - fontScale)) best = size;
  }
  return best.name;
}

/** A UTC offset in minutes as `UTC+05:30`, `UTC-03:00` or `UTC+00:00`. */
export function formatUtcOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const total = Math.abs(Math.round(minutes));
  const hours = String(Math.floor(total / 60)).padStart(2, '0');
  const rest = String(total % 60).padStart(2, '0');
  return `UTC${sign}${hours}:${rest}`;
}

/** Bytes in binary gigabytes, one decimal place. */
export function formatMemory(bytes: number): string {
  return `${(bytes / 2 ** 30).toFixed(1)} GiB`;
}

/** A number with at most two decimal places and no trailing zeros. */
export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const SEPARATOR_NAMES: Record<number, string> = {
  0x20: 'Space',
  0x27: 'Apostrophe',
  0x2c: 'Comma',
  0x2e: 'Full stop',
  0xa0: 'No-break space',
  0x2009: 'Thin space',
  0x2019: 'Right single quotation mark',
  0x202f: 'Narrow no-break space',
  0x66b: 'Arabic decimal separator',
  0x66c: 'Arabic thousands separator',
};

/**
 * A decimal or grouping separator, named, since several are spaces that cannot be seen:
 * `, (Comma)`, `Space`, `No-break space (U+00A0)`.
 */
export function describeSeparator(separator: string | null): string {
  if (separator === null) return NOT_AVAILABLE;
  if (separator === '') return 'None';
  const codePoints = [...separator].map((character) => character.codePointAt(0) ?? 0);
  if (codePoints.length === 1) {
    const code = codePoints[0];
    const name = SEPARATOR_NAMES[code];
    const invisible = /\s/.test(separator);
    if (invisible) return name ? `${name} (${unicodeName(code)})` : unicodeName(code);
    return name ? `${separator} (${name})` : `${separator} (${unicodeName(code)})`;
  }
  return `${separator} (${codePoints.map(unicodeName).join(' ')})`;
}

function unicodeName(code: number): string {
  return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
}

function onOff(value: boolean | null): string {
  if (value === null) return NOT_AVAILABLE;
  return value ? 'On' : 'Off';
}

function orNotAvailable(value: string | null | undefined): string {
  return value === null || value === undefined || value === '' ? NOT_AVAILABLE : value;
}

function joinPresent(parts: (string | null | undefined)[], separator = ' '): string | null {
  const present = parts.filter((part): part is string => Boolean(part));
  return present.length > 0 ? present.join(separator) : null;
}

/** What Hermes reports about itself through `HermesInternal.getRuntimeProperties()`. */
export type HermesProperties = Record<string, string | number | boolean | undefined>;

/**
 * Hermes's version as it reports it, such as `for RN 0.81.0 (Static Hermes, bytecode 99)`,
 * or null when it reports nothing useful.
 */
export function hermesVersion(properties: HermesProperties): string | null {
  const release = properties['OSS Release Version'];
  const bytecode = properties['Bytecode Version'];
  const details = [
    properties['Static Hermes'] === true ? 'Static Hermes' : null,
    typeof bytecode === 'number' || typeof bytecode === 'string' ? `bytecode ${bytecode}` : null,
  ].filter(Boolean);
  const version = typeof release === 'string' && release !== '' ? release : null;
  if (details.length === 0) return version;
  return version ? `${version} (${details.join(', ')})` : details.join(', ');
}

/** The orientation the screen's current size implies. */
export function orientation(width: number, height: number): string {
  if (width === height) return 'Square';
  return width > height ? 'Landscape' : 'Portrait';
}

function size(width: number, height: number): string {
  return `${formatNumber(width)} \u00d7 ${formatNumber(height)}`;
}

function hasBatteryLevel(level: number | null): level is number {
  return level !== null && level >= 0;
}

function batteryLevel(level: number | null): string {
  if (!hasBatteryLevel(level)) return NOT_AVAILABLE;
  return `${Math.round(level * 100)} %`;
}

/** The values as titled sections of labelled rows, in the order the screen shows them. */
export function buildSections(snapshot: DeviceSnapshot): InfoSection[] {
  const { device, system, screen, locale, app, accessibility, battery } = snapshot;
  const { insets } = screen;
  const currency = joinPresent([locale.currencyCode, locale.currencySymbol ? `(${locale.currencySymbol})` : null]);
  const runtime =
    app.runtime === 'expo-go'
      ? joinPresent(['Expo Go', app.expoGoVersion])
      : app.runtime === 'app'
        ? 'Installed app'
        : null;

  const sections: InfoSection[] = [
    {
      title: 'Device',
      rows: [
        { key: 'model', label: 'Model', value: orNotAvailable(device.modelName) },
        { key: 'model-id', label: 'Identifier', value: orNotAvailable(device.modelId) },
        { key: 'manufacturer', label: 'Manufacturer', value: orNotAvailable(device.manufacturer) },
        { key: 'kind', label: 'Type', value: device.kind ? DEVICE_KIND_LABELS[device.kind] : NOT_AVAILABLE },
        { key: 'simulator', label: 'Simulator', value: device.isPhysical ? 'No' : 'Yes' },
        {
          key: 'memory',
          label: 'Memory',
          value: device.totalMemoryBytes ? formatMemory(device.totalMemoryBytes) : NOT_AVAILABLE,
        },
        {
          key: 'cpu',
          label: 'CPU architecture',
          value: device.cpuArchitectures?.length ? device.cpuArchitectures.join(', ') : NOT_AVAILABLE,
        },
      ],
    },
    {
      title: 'System',
      rows: [
        { key: 'os', label: 'Name', value: orNotAvailable(system.osName) },
        { key: 'os-version', label: 'Version', value: orNotAvailable(system.osVersion) },
        { key: 'os-build', label: 'Build', value: orNotAvailable(system.osBuild) },
      ],
    },
    {
      title: 'Screen',
      rows: [
        { key: 'points', label: 'Size in points', value: size(screen.width, screen.height) },
        {
          key: 'pixels',
          label: 'Size in pixels',
          value: size(Math.round(screen.width * screen.scale), Math.round(screen.height * screen.scale)),
        },
        { key: 'scale', label: 'Scale', value: `@${formatNumber(screen.scale)}x` },
        { key: 'orientation', label: 'Orientation', value: orientation(screen.width, screen.height) },
        {
          key: 'insets',
          label: 'Safe area insets',
          value: `top ${formatNumber(insets.top)}, right ${formatNumber(insets.right)}, bottom ${formatNumber(insets.bottom)}, left ${formatNumber(insets.left)}`,
          long: true,
        },
        {
          key: 'appearance',
          // The app's own appearance, which can be set apart from the system's in Settings.
          label: 'App appearance',
          value: screen.colorScheme === null ? NOT_AVAILABLE : screen.colorScheme === 'dark' ? 'Dark' : 'Light',
        },
        { key: 'text-size', label: 'Text size', value: textSizeName(screen.fontScale) },
        { key: 'font-scale', label: 'Font scale', value: `${formatNumber(screen.fontScale)}x` },
      ],
    },
    {
      title: 'Language and region',
      rows: [
        {
          key: 'languages',
          label: 'Languages',
          value: locale.languages.length > 0 ? locale.languages.join(', ') : NOT_AVAILABLE,
          long: locale.languages.length > 2,
        },
        { key: 'region', label: 'Region', value: orNotAvailable(locale.region) },
        { key: 'calendar', label: 'Calendar', value: orNotAvailable(locale.calendar) },
        {
          key: 'first-weekday',
          label: 'First day of week',
          value: locale.firstWeekday ? (WEEKDAYS[locale.firstWeekday - 1] ?? NOT_AVAILABLE) : NOT_AVAILABLE,
        },
        { key: 'time-zone', label: 'Time zone', value: orNotAvailable(locale.timeZone) },
        { key: 'utc-offset', label: 'UTC offset', value: formatUtcOffset(locale.utcOffsetMinutes) },
        {
          key: 'clock',
          label: 'Clock',
          value: locale.uses24HourClock === null ? NOT_AVAILABLE : locale.uses24HourClock ? '24-hour' : '12-hour',
        },
        {
          key: 'measurement',
          label: 'Measurement system',
          value: locale.measurementSystem ? MEASUREMENT_LABELS[locale.measurementSystem] : NOT_AVAILABLE,
        },
        {
          key: 'temperature',
          label: 'Temperature',
          value:
            locale.temperatureUnit === null
              ? NOT_AVAILABLE
              : locale.temperatureUnit === 'celsius'
                ? 'Celsius'
                : 'Fahrenheit',
        },
        { key: 'decimal', label: 'Decimal separator', value: describeSeparator(locale.decimalSeparator) },
        { key: 'grouping', label: 'Grouping separator', value: describeSeparator(locale.groupingSeparator) },
        { key: 'currency', label: 'Currency', value: orNotAvailable(currency) },
        {
          key: 'direction',
          label: 'Text direction',
          value:
            locale.textDirection === null
              ? NOT_AVAILABLE
              : locale.textDirection === 'rtl'
                ? 'Right to left'
                : 'Left to right',
        },
      ],
    },
    {
      title: 'App',
      rows: [
        { key: 'app-version', label: 'Version', value: orNotAvailable(app.version) },
        { key: 'app-build', label: 'Build', value: orNotAvailable(app.build) },
        { key: 'runtime', label: 'Running in', value: orNotAvailable(runtime) },
        { key: 'expo-sdk', label: 'Expo SDK', value: orNotAvailable(app.expoSdk) },
        {
          key: 'js-engine',
          label: 'JavaScript engine',
          value: joinPresent([app.jsEngine, app.jsEngineVersion]) ?? NOT_AVAILABLE,
          long: app.jsEngineVersion !== null,
        },
      ],
    },
    {
      title: 'Accessibility',
      rows: [
        { key: 'voiceover', label: 'VoiceOver', value: onOff(accessibility.screenReader) },
        { key: 'reduce-motion', label: 'Reduce Motion', value: onOff(accessibility.reduceMotion) },
        { key: 'reduce-transparency', label: 'Reduce Transparency', value: onOff(accessibility.reduceTransparency) },
        { key: 'bold-text', label: 'Bold Text', value: onOff(accessibility.boldText) },
        { key: 'increase-contrast', label: 'Increase Contrast', value: onOff(accessibility.increaseContrast) },
        { key: 'grayscale', label: 'Grayscale', value: onOff(accessibility.grayscale) },
        { key: 'classic-invert', label: 'Classic Invert', value: onOff(accessibility.classicInvert) },
      ],
    },
    {
      title: 'Battery',
      rows: [
        { key: 'battery-level', label: 'Level', value: batteryLevel(battery.level) },
        {
          key: 'battery-state',
          label: 'State',
          value: battery.state ? BATTERY_LABELS[battery.state] : NOT_AVAILABLE,
        },
        { key: 'low-power', label: 'Low Power Mode', value: onOff(battery.lowPowerMode) },
      ],
      ...(hasBatteryLevel(battery.level) ? { footer: BATTERY_ROUNDING_NOTE } : {}),
    },
    {
      title: 'Web view',
      rows: [
        {
          key: 'user-agent',
          label: 'User agent',
          value: snapshot.userAgent === null ? 'Reading\u2026' : orNotAvailable(snapshot.userAgent),
          long: true,
        },
      ],
    },
  ];
  return sections;
}

/** All sections as plain text, one `Label: value` line per row, for pasting into a bug report. */
export function summaryText(appName: string, sections: readonly InfoSection[]): string {
  const blocks = sections.map(
    (section) => [section.title, ...section.rows.map((row) => `${row.label}: ${row.value}`)].join('\n'),
  );
  return [`${appName} device information`, ...blocks].join('\n\n') + '\n';
}
