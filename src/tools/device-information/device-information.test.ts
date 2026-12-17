import {
  BATTERY_ROUNDING_NOTE,
  buildSections,
  describeSeparator,
  type DeviceSnapshot,
  formatMemory,
  formatUtcOffset,
  hermesVersion,
  NOT_AVAILABLE,
  orientation,
  summaryText,
  textSizeName,
} from './device-information';

const TIMES = String.fromCodePoint(0xd7);

const SNAPSHOT: DeviceSnapshot = {
  device: {
    modelName: 'iPhone 16 Pro',
    modelId: 'iPhone17,1',
    manufacturer: 'Apple',
    kind: 'phone',
    isPhysical: true,
    totalMemoryBytes: 8 * 2 ** 30,
    cpuArchitectures: ['arm64'],
  },
  system: { osName: 'iOS', osVersion: '26.1', osBuild: '23B85' },
  screen: {
    width: 402,
    height: 874,
    scale: 3,
    fontScale: 1,
    insets: { top: 62, right: 0, bottom: 34, left: 0 },
    colorScheme: 'dark',
  },
  locale: {
    languages: ['en-GB', 'fr-FR', 'de-DE'],
    region: 'GB',
    calendar: 'gregory',
    firstWeekday: 2,
    timeZone: 'Europe/London',
    utcOffsetMinutes: 0,
    uses24HourClock: true,
    measurementSystem: 'uk',
    temperatureUnit: 'celsius',
    decimalSeparator: '.',
    groupingSeparator: ',',
    currencyCode: 'GBP',
    currencySymbol: '\u00a3',
    textDirection: 'ltr',
  },
  app: {
    version: '0.1.0',
    build: null,
    runtime: 'expo-go',
    expoGoVersion: '58.0.2',
    expoSdk: '58.0.0',
    jsEngine: 'Hermes',
    jsEngineVersion: '0.15.0',
  },
  accessibility: {
    screenReader: false,
    reduceMotion: true,
    reduceTransparency: false,
    boldText: true,
    increaseContrast: false,
    grayscale: null,
    classicInvert: false,
  },
  battery: { level: 0.734, state: 'charging', lowPowerMode: false },
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
};

function valueOf(snapshot: DeviceSnapshot, key: string): string | undefined {
  for (const section of buildSections(snapshot)) {
    const row = section.rows.find((candidate) => candidate.key === key);
    if (row) return row.value;
  }
  return undefined;
}

describe('formatUtcOffset', () => {
  it('writes hours and minutes with a sign', () => {
    expect(formatUtcOffset(0)).toBe('UTC+00:00');
    expect(formatUtcOffset(60)).toBe('UTC+01:00');
    expect(formatUtcOffset(330)).toBe('UTC+05:30');
    expect(formatUtcOffset(345)).toBe('UTC+05:45');
    expect(formatUtcOffset(-180)).toBe('UTC-03:00');
    expect(formatUtcOffset(-570)).toBe('UTC-09:30');
    expect(formatUtcOffset(840)).toBe('UTC+14:00');
  });
});

describe('textSizeName', () => {
  it('names the iOS text size steps', () => {
    expect(textSizeName(1)).toBe('Large (default)');
    expect(textSizeName(0.823)).toBe('Extra small');
    expect(textSizeName(1.353)).toBe('Extra extra extra large');
    expect(textSizeName(3.571)).toBe('Accessibility extra extra extra large');
  });

  it('picks the nearest step for other scales', () => {
    expect(textSizeName(1.12)).toBe('Extra large');
    expect(textSizeName(0.5)).toBe('Extra small');
    expect(textSizeName(10)).toBe('Accessibility extra extra extra large');
  });
});

describe('describeSeparator', () => {
  it('names visible separators', () => {
    expect(describeSeparator('.')).toBe('. (Full stop)');
    expect(describeSeparator(',')).toBe(', (Comma)');
    expect(describeSeparator("'")).toBe("' (Apostrophe)");
  });

  it('names the spaces, which cannot be seen', () => {
    expect(describeSeparator(' ')).toBe('Space (U+0020)');
    expect(describeSeparator(String.fromCodePoint(0xa0))).toBe('No-break space (U+00A0)');
    expect(describeSeparator(String.fromCodePoint(0x202f))).toBe('Narrow no-break space (U+202F)');
    expect(describeSeparator(String.fromCodePoint(0x2007))).toBe('U+2007');
  });

  it('gives the code point of unnamed characters', () => {
    expect(describeSeparator(String.fromCodePoint(0x2019))).toBe(
      `${String.fromCodePoint(0x2019)} (Right single quotation mark)`,
    );
    expect(describeSeparator('/')).toBe('/ (U+002F)');
  });

  it('handles missing and empty values', () => {
    expect(describeSeparator(null)).toBe(NOT_AVAILABLE);
    expect(describeSeparator('')).toBe('None');
  });
});

describe('formatMemory', () => {
  it('writes binary gigabytes', () => {
    expect(formatMemory(8 * 2 ** 30)).toBe('8.0 GiB');
    expect(formatMemory(5_905_580_032)).toBe('5.5 GiB');
  });
});

describe('hermesVersion', () => {
  it('gives the release, kind and bytecode version Hermes reports', () => {
    expect(
      hermesVersion({
        'Bytecode Version': 99,
        'Static Hermes': true,
        'OSS Release Version': 'for RN 0.88.2',
        GC: 'hades (concurrent)',
      }),
    ).toBe('for RN 0.88.2 (Static Hermes, bytecode 99)');
    expect(hermesVersion({ 'OSS Release Version': '0.12.0', 'Static Hermes': false })).toBe('0.12.0');
    expect(hermesVersion({ 'Bytecode Version': 96 })).toBe('bytecode 96');
    expect(hermesVersion({})).toBeNull();
  });
});

describe('orientation', () => {
  it('follows the longer side', () => {
    expect(orientation(402, 874)).toBe('Portrait');
    expect(orientation(874, 402)).toBe('Landscape');
    expect(orientation(500, 500)).toBe('Square');
  });
});

describe('buildSections', () => {
  it('lists the sections in order', () => {
    expect(buildSections(SNAPSHOT).map((section) => section.title)).toEqual([
      'Device',
      'System',
      'Screen',
      'Language and region',
      'App',
      'Accessibility',
      'Battery',
      'Web view',
    ]);
  });

  it('gives every row a unique key', () => {
    const keys = buildSections(SNAPSHOT).flatMap((section) => section.rows.map((row) => row.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('works out the screen in pixels', () => {
    expect(valueOf(SNAPSHOT, 'points')).toBe(`402 ${TIMES} 874`);
    expect(valueOf(SNAPSHOT, 'pixels')).toBe(`1206 ${TIMES} 2622`);
    expect(valueOf(SNAPSHOT, 'scale')).toBe('@3x');
    const fractional = { ...SNAPSHOT, screen: { ...SNAPSHOT.screen, width: 375, height: 812, scale: 2.88 } };
    expect(valueOf(fractional, 'pixels')).toBe(`1080 ${TIMES} 2339`);
    expect(valueOf(fractional, 'scale')).toBe('@2.88x');
  });

  it('describes the settings in words', () => {
    expect(valueOf(SNAPSHOT, 'appearance')).toBe('Dark');
    expect(valueOf(SNAPSHOT, 'first-weekday')).toBe('Monday');
    expect(valueOf(SNAPSHOT, 'clock')).toBe('24-hour');
    expect(valueOf(SNAPSHOT, 'measurement')).toBe('UK');
    expect(valueOf(SNAPSHOT, 'currency')).toBe('GBP (\u00a3)');
    expect(valueOf(SNAPSHOT, 'battery-level')).toBe('73 %');
    expect(valueOf(SNAPSHOT, 'battery-state')).toBe('Charging');
    expect(valueOf(SNAPSHOT, 'runtime')).toBe('Expo Go 58.0.2');
    expect(valueOf(SNAPSHOT, 'js-engine')).toBe('Hermes 0.15.0');
    expect(valueOf(SNAPSHOT, 'simulator')).toBe('No');
  });

  it('says what could not be read', () => {
    const simulator: DeviceSnapshot = {
      ...SNAPSHOT,
      device: { ...SNAPSHOT.device, isPhysical: false, totalMemoryBytes: null, cpuArchitectures: [] },
      screen: { ...SNAPSHOT.screen, colorScheme: null },
      app: { ...SNAPSHOT.app, runtime: 'app', jsEngine: 'JavaScriptCore', jsEngineVersion: null },
      battery: { level: -1, state: 'unknown', lowPowerMode: null },
      userAgent: null,
    };
    expect(valueOf(simulator, 'simulator')).toBe('Yes');
    expect(valueOf(simulator, 'memory')).toBe(NOT_AVAILABLE);
    expect(valueOf(simulator, 'cpu')).toBe(NOT_AVAILABLE);
    expect(valueOf(simulator, 'appearance')).toBe(NOT_AVAILABLE);
    expect(valueOf(simulator, 'battery-level')).toBe(NOT_AVAILABLE);
    expect(valueOf(simulator, 'battery-state')).toBe('Unknown');
    expect(valueOf(simulator, 'low-power')).toBe(NOT_AVAILABLE);
    expect(valueOf(simulator, 'app-build')).toBe(NOT_AVAILABLE);
    expect(valueOf(simulator, 'runtime')).toBe('Installed app');
    expect(valueOf(simulator, 'js-engine')).toBe('JavaScriptCore');
    expect(valueOf(simulator, 'grayscale')).toBe(NOT_AVAILABLE);
    expect(valueOf(simulator, 'user-agent')).toBe(`Reading${String.fromCodePoint(0x2026)}`);
  });

  it('notes the rounded battery level only when there is a level', () => {
    const batteryFooter = (snapshot: DeviceSnapshot) =>
      buildSections(snapshot).find((section) => section.title === 'Battery')?.footer;
    expect(batteryFooter(SNAPSHOT)).toBe(BATTERY_ROUNDING_NOTE);
    expect(batteryFooter({ ...SNAPSHOT, battery: { ...SNAPSHOT.battery, level: -1 } })).toBeUndefined();
    expect(batteryFooter({ ...SNAPSHOT, battery: { ...SNAPSHOT.battery, level: null } })).toBeUndefined();
    const others = buildSections(SNAPSHOT).filter((section) => section.title !== 'Battery');
    expect(others.every((section) => section.footer === undefined)).toBe(true);
  });
});

describe('summaryText', () => {
  it('writes every section as plain text', () => {
    const text = summaryText('IT Tools', buildSections(SNAPSHOT));
    expect(text.startsWith('IT Tools device information\n\nDevice\nModel: iPhone 16 Pro\nIdentifier: iPhone17,1\n')).toBe(
      true,
    );
    expect(text).toContain('\n\nSystem\nName: iOS\nVersion: 26.1\nBuild: 23B85\n\nScreen\n');
    expect(text).toContain('Safe area insets: top 62, right 0, bottom 34, left 0\n');
    expect(text).toContain('Languages: en-GB, fr-FR, de-DE\n');
    expect(text).toContain('Time zone: Europe/London\nUTC offset: UTC+00:00\n');
    expect(text).toContain('Reduce Motion: On\n');
    expect(text.endsWith(`\n\nWeb view\nUser agent: ${SNAPSHOT.userAgent}\n`)).toBe(true);
    expect(text).not.toMatch(/undefined|null|NaN/);
  });

  it('leaves the battery note out of the copied text', () => {
    const text = summaryText('IT Tools', buildSections(SNAPSHOT));
    expect(text).toContain('\n\nBattery\nLevel: 73 %\nState: Charging\nLow Power Mode: Off\n\nWeb view\n');
    expect(text).not.toContain(BATTERY_ROUNDING_NOTE);
    expect(text).not.toContain('rounds');
  });
});
