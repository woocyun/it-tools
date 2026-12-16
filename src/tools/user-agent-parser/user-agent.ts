/**
 * A small User-Agent parser: a few tables of rules, checked in order, for the browsers, engines, systems, devices
 * and bots that are common today. It reads only what the string states and adds notes where the string is known to
 * be frozen, reduced or misleading.
 */

export type DeviceType = 'desktop' | 'phone' | 'tablet' | 'tv' | 'console' | 'bot' | 'client';

export type Named = {
  name: string;
  /** The version as the string gives it, or null when it gives none. */
  version: string | null;
};

export type UserAgent = {
  browser: Named | null;
  engine: Named | null;
  os: Named | null;
  device: {
    type: DeviceType | null;
    vendor: string | null;
    model: string | null;
  };
  /** The processor architecture, such as "x86-64", or null when not stated. */
  cpu: string | null;
  /** Things worth knowing about this string, such as parts that are frozen. */
  notes: string[];
  /** False when nothing in the string was recognised. */
  recognised: boolean;
};

export const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  desktop: 'Desktop',
  phone: 'Phone',
  tablet: 'Tablet',
  tv: 'TV',
  console: 'Game console',
  bot: 'Bot or crawler',
  client: 'Script or HTTP client',
};

/** A version: digits and dots, as in "17.4" or "131.0.6778.204". */
const V = '(\\d+(?:\\.\\d+)*)';

type Rule = {
  name: string;
  pattern: RegExp;
  note?: string;
};

function rule(name: string, pattern: string, flags = '', note?: string): Rule {
  return { name, pattern: new RegExp(pattern, flags), note };
}

/** Crawlers and bots that say who they are. The version, when there is one, follows a slash. */
const BOTS: readonly Rule[] = [
  ['Googlebot', 'Googlebot(?:-Image|-News|-Video)?'],
  ['Google AdsBot', 'AdsBot-Google(?:-Mobile)?'],
  ['Google Inspection Tool', 'Google-InspectionTool'],
  ['Google Storebot', 'Storebot-Google'],
  ['Google AdSense', 'Mediapartners-Google'],
  ['Bingbot', 'bingbot'],
  ['Bing Preview', 'BingPreview'],
  ['DuckDuckBot', 'DuckDuckBot'],
  ['Baiduspider', 'Baiduspider'],
  ['YandexBot', 'Yandex[A-Za-z]*Bot'],
  ['Applebot', 'Applebot'],
  ['Facebook crawler', 'facebookexternalhit'],
  ['Meta crawler', 'meta-externalagent'],
  ['Twitterbot', 'Twitterbot'],
  ['Slackbot', 'Slackbot(?:-LinkExpanding)?'],
  ['Discordbot', 'Discordbot'],
  ['LinkedInBot', 'LinkedInBot'],
  ['TelegramBot', 'TelegramBot'],
  ['WhatsApp link preview', 'WhatsApp'],
  ['Pinterestbot', 'Pinterestbot'],
  ['Redditbot', 'redditbot'],
  ['AhrefsBot', 'AhrefsBot'],
  ['SemrushBot', 'SemrushBot'],
  ['MJ12bot', 'MJ12bot'],
  ['DotBot', 'DotBot'],
  ['PetalBot', 'PetalBot'],
  ['Sogou spider', 'Sogou (?:web|inst) spider'],
  ['Yahoo Slurp', 'Yahoo! Slurp'],
  ['GPTBot', 'GPTBot'],
  ['ChatGPT-User', 'ChatGPT-User'],
  ['OAI-SearchBot', 'OAI-SearchBot'],
  ['ClaudeBot', 'ClaudeBot'],
  ['Claude-User', 'Claude-User'],
  ['PerplexityBot', 'PerplexityBot'],
  ['CCBot', 'CCBot'],
  ['Bytespider', 'Bytespider'],
  ['Amazonbot', 'Amazonbot'],
  ['Internet Archive', 'ia_archiver|archive\\.org_bot'],
  ['UptimeRobot', 'UptimeRobot'],
  ['Lighthouse', 'Chrome-Lighthouse'],
].map(([name, token]) => rule(name, `\\b(?:${token})(?:[/ ]${V})?`, 'i'));

/** Command-line tools and libraries. */
const CLIENTS: readonly Rule[] = [
  ['curl', 'curl'],
  ['Wget', 'Wget'],
  ['HTTPie', 'HTTPie'],
  ['Python Requests', 'python-requests'],
  ['Python urllib', 'Python-urllib'],
  ['HTTPX', 'python-httpx'],
  ['aiohttp', 'aiohttp'],
  ['Go', 'Go-http-client'],
  ['OkHttp', 'okhttp'],
  ['Axios', 'axios'],
  ['node-fetch', 'node-fetch'],
  ['Node.js', 'undici|node'],
  ['Postman', 'PostmanRuntime'],
  ['Insomnia', 'insomnia'],
  ['Apache HttpClient', 'Apache-HttpClient'],
  ['Java', 'Java'],
  ['Dart', 'Dart'],
  ['libwww-perl', 'libwww-perl'],
  ['Ruby', 'Ruby'],
  ['PowerShell', 'WindowsPowerShell|PowerShell'],
  ['CFNetwork', 'CFNetwork'],
].map(([name, token]) => rule(name, `(?:^|\\s)(?:${token})/${V}`, 'i'));

/** Apps that open links in a browser of their own, built on the system's web view. Checked before the browsers. */
const IN_APP: readonly Rule[] = [
  rule('Instagram', `\\bInstagram ${V}`),
  rule('Threads', `\\bBarcelona ${V}`),
  rule('Facebook Messenger', `(?:FBAN/MessengerForiOS|FB_IAB/Orca-Android)[^\\]]*?FBAV/${V}`),
  rule('Facebook', `\\bFBAV/${V}`),
  rule('Facebook', '\\bFBAN/FBIOS|\\bFB_IAB/'),
  rule('TikTok', `\\bmusical_ly_${V}`),
  rule('TikTok', '\\b(?:BytedanceWebview|TikTok)\\b'),
  rule('Snapchat', `\\bSnapchat/${V}`),
  rule('Pinterest', `\\bPinterest for (?:iOS|Android)/${V}`),
  rule('Pinterest', '\\[Pinterest/(?:iOS|Android)\\]'),
  rule('LinkedIn', `\\bLinkedInApp(?:/${V})?`),
  rule('X (Twitter)', '\\bTwitter for (?:iPhone|iPad|Android)|\\bTwitterAndroid\\b'),
  rule('LINE', `\\bLine/${V}`),
  rule('WeChat', `\\bMicroMessenger/${V}`),
  rule('Google app', `\\bGSA/${V}`),
  rule('Discord', `\\bdiscord/${V}`),
];

/** Browsers, most specific first: many name Chrome and Safari as well as themselves. */
const BROWSERS: readonly Rule[] = [
  rule('Microsoft Edge', `\\bEdg(?:A|iOS)?/${V}`),
  rule(
    'Microsoft Edge (legacy)',
    `\\bEdge/${V}`,
    '',
    'This is the original Microsoft Edge, built on EdgeHTML, not the Chromium-based Edge.',
  ),
  rule('Opera Mini', `\\bOpera Mini/${V}`),
  rule('Opera', `\\b(?:OPR|OPiOS|OPT)/${V}`),
  rule('Opera', `^Opera/[\\d.]+ .*\\bVersion/${V}`),
  rule('Samsung Internet', `\\bSamsungBrowser/${V}`),
  rule('Yandex Browser', `\\bYaBrowser/${V}`),
  rule('Vivaldi', `\\bVivaldi/${V}`),
  rule('Brave', `\\bBrave/${V}`),
  rule('UC Browser', `\\bUC ?Browser/${V}`),
  rule('DuckDuckGo', `\\b(?:Ddg|DuckDuckGo)/${V}`),
  rule('Silk', `\\bSilk/${V}`),
  rule('Huawei Browser', `\\bHuaweiBrowser/${V}`),
  rule('MIUI Browser', `\\bMiuiBrowser/${V}`),
  rule('Firefox', `\\bFxiOS/${V}`),
  rule('Chrome', `\\bCriOS/${V}`),
  rule('Electron', `\\bElectron/${V}`, '', 'Electron is a desktop app framework built on Chromium.'),
  rule('Headless Chrome', `\\bHeadlessChrome/${V}`, '', 'Headless Chrome usually means automation, such as tests or scraping.'),
  rule('Firefox', `\\bFirefox/${V}`),
  rule('Internet Explorer', `\\bMSIE ${V}`),
  rule('Internet Explorer', `\\bTrident/7\\.0;.*?\\brv:${V}`),
  rule('Chromium', `\\bChromium/${V}`),
  rule('Chrome', `\\bChrome/${V}`),
  rule('Nintendo Browser', `\\bNintendoBrowser/${V}`),
  rule('Safari', `\\bVersion/${V}(?: Mobile/\\w+)?(?: Mobile)? Safari/`),
];

type DeviceRule = {
  pattern: RegExp;
  type: DeviceType;
  vendor: string | null;
  model: string | null;
};

/** TVs and consoles, recognised anywhere in the string. */
const TVS_AND_CONSOLES: readonly DeviceRule[] = [
  { pattern: /\bXbox Series X\b/, type: 'console', vendor: 'Microsoft', model: 'Xbox Series X' },
  { pattern: /\bXbox Series S\b/, type: 'console', vendor: 'Microsoft', model: 'Xbox Series S' },
  { pattern: /\bXbox One\b/, type: 'console', vendor: 'Microsoft', model: 'Xbox One' },
  { pattern: /\bXbox\b/, type: 'console', vendor: 'Microsoft', model: 'Xbox' },
  { pattern: /\bPlayStation 5\b/, type: 'console', vendor: 'Sony', model: 'PlayStation 5' },
  { pattern: /\bPlayStation 4\b/, type: 'console', vendor: 'Sony', model: 'PlayStation 4' },
  { pattern: /\bPlayStation Vita\b/, type: 'console', vendor: 'Sony', model: 'PlayStation Vita' },
  { pattern: /\bNintendo Switch\b/, type: 'console', vendor: 'Nintendo', model: 'Switch' },
  { pattern: /\bNintendo WiiU\b/, type: 'console', vendor: 'Nintendo', model: 'Wii U' },
  { pattern: /\bNintendo 3DS\b/, type: 'console', vendor: 'Nintendo', model: '3DS' },
  { pattern: /\bApple ?TV\b|\bAppleTV/, type: 'tv', vendor: 'Apple', model: 'Apple TV' },
  { pattern: /\bCrKey\b/, type: 'tv', vendor: 'Google', model: 'Chromecast' },
  { pattern: /\bAFT[A-Z0-9]*\b/, type: 'tv', vendor: 'Amazon', model: 'Fire TV' },
  { pattern: /\bSHIELD Android TV\b/, type: 'tv', vendor: 'NVIDIA', model: 'SHIELD TV' },
  { pattern: /\bBRAVIA\b/, type: 'tv', vendor: 'Sony', model: 'BRAVIA' },
  { pattern: /\bSMART-TV\b.*\bTizen\b|\bTizen\b.*\bSMART-TV\b/, type: 'tv', vendor: 'Samsung', model: null },
  { pattern: /\bWeb0S\b|\bwebOS\.TV\b|\bNetCast\b/i, type: 'tv', vendor: 'LG', model: null },
  { pattern: /\bRoku\b/, type: 'tv', vendor: 'Roku', model: null },
  { pattern: /\b(?:Android TV|GoogleTV|SMART-TV|SmartTV|HbbTV)\b/i, type: 'tv', vendor: null, model: null },
];

/** Android device makers, from the start of the model name. */
const ANDROID_VENDORS: readonly [RegExp, string][] = [
  [/^(?:SM-|GT-|SGH-|SCH-|Galaxy)/i, 'Samsung'],
  [/^(?:Pixel|Nexus)\b/, 'Google'],
  [/^(?:Redmi|POCO|Mi |MI |MIX|M\d{4}[A-Z]\d|2\d{3}[A-Z0-9]{4,}$|Xiaomi)/i, 'Xiaomi'],
  [/^(?:ONEPLUS|OnePlus|(?:IN|KB|LE|NE|HD|GM)\d{4}$)/, 'OnePlus'],
  [/^(?:CPH\d|OPPO)/i, 'OPPO'],
  [/^RMX\d/, 'realme'],
  [/^(?:vivo|V\d{4}[A-Z]?$)/i, 'vivo'],
  [/^(?:moto|motorola|XT\d{4})/i, 'Motorola'],
  [/^(?:LM-|LG-|LG )/i, 'LG'],
  [/^HONOR/i, 'Honor'],
  [/^(?:HUAWEI|[A-Z]{3}-(?:L|AL|TL|LX|NX|AN)\d)/i, 'Huawei'],
  [/^(?:XQ-|SO-\d|Xperia)/, 'Sony'],
  [/^Nokia/i, 'Nokia'],
  [/^(?:ASUS|ZenFone)/i, 'ASUS'],
  [/^Lenovo/i, 'Lenovo'],
  [/^KF[A-Z]{2,4}\b/, 'Amazon'],
  [/^Infinix/i, 'Infinix'],
  [/^TECNO/i, 'TECNO'],
  [/^Nothing\b|^A0(?:63|65|142)$/, 'Nothing'],
  [/^Fairphone|^FP\d\b/i, 'Fairphone'],
];

const WINDOWS_VERSIONS: Record<string, string> = {
  '10.0': '10 or 11',
  '6.4': '10 (preview)',
  '6.3': '8.1',
  '6.2': '8',
  '6.1': '7',
  '6.0': 'Vista',
  '5.2': 'XP x64 or Server 2003',
  '5.1': 'XP',
  '5.01': '2000 SP1',
  '5.0': '2000',
};

/** Removes what is often pasted with the string: a header name, quotes and line breaks. */
export function cleanUserAgent(input: string): string {
  let text = input.replace(/\s+/g, ' ').trim();
  text = text.replace(/^user-agent\s*:\s*/i, '');
  const quoted = /^(["'])(.*)\1$/.exec(text);
  if (quoted) text = quoted[2].trim();
  return text;
}

function match(rules: readonly Rule[], ua: string): { rule: Rule; version: string | null } | null {
  for (const candidate of rules) {
    const found = candidate.pattern.exec(ua);
    if (found) return { rule: candidate, version: found[1] ?? null };
  }
  return null;
}

function dotted(version: string): string {
  return version.replace(/_/g, '.');
}

function majorOf(version: string | null): number {
  return version ? Number.parseInt(version, 10) : Number.NaN;
}

/** The parts of the first parenthesised comment that holds `token`, such as ["Linux", "Android 14", "Pixel 8"]. */
function commentParts(ua: string, token: RegExp): string[] {
  // One level of nesting is allowed, for models such as "moto g(30)".
  const comments = ua.match(/\((?:[^()]|\([^()]*\))*\)/g) ?? [];
  for (const comment of comments) {
    if (token.test(comment)) {
      return comment
        .slice(1, -1)
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean);
    }
  }
  return [];
}

/** The device model an Android string names, read from the parts after "Android x". */
function androidModel(ua: string): string | null {
  const parts = commentParts(ua, /\bAndroid\b/);
  const at = parts.findIndex((part) => /^Android\b/.test(part));
  if (at < 0) return null;
  for (const part of parts.slice(at + 1)) {
    if (/^(?:U|I|N|wv|Mobile|Tablet|TV|rv:.*|[a-z]{2}(?:[-_][a-zA-Z]{2,4})?)$/.test(part)) continue;
    const model = part
      .replace(/\s*Build\/.*$/, '')
      .replace(/^SAMSUNG[ -](?=SM-|GT-)/i, '')
      .trim();
    return model === '' ? null : model;
  }
  return null;
}

function cpuOf(ua: string): { cpu: string | null; note?: string } {
  if (/\bWOW64\b/.test(ua)) {
    return { cpu: 'x86-64', note: 'WOW64 means a 32-bit browser running on 64-bit Windows.' };
  }
  if (/\b(?:x86_64|x86-64|x64|Win64|amd64)\b/i.test(ua)) return { cpu: 'x86-64' };
  if (/\b(?:aarch64|arm64)\b/i.test(ua)) return { cpu: 'ARM64' };
  if (/\barm(?:v\d+\w*)?\b/i.test(ua)) return { cpu: 'ARM' };
  if (/\b(?:i[3-6]86|x86)\b/i.test(ua)) return { cpu: 'x86' };
  if (/\b(?:PPC|PowerPC)\b/i.test(ua)) return { cpu: 'PowerPC' };
  return { cpu: null };
}

type Os = Named & { family: 'ios' | 'mac' | 'android' | 'windows' | 'linux' | 'chromeos' | 'tv' | 'console' | 'other' };

function osOf(ua: string, notes: string[]): Os | null {
  let found: RegExpExecArray | null;

  if ((found = /\bWindows Phone(?: OS)? ([\d.]+)/.exec(ua))) {
    return { name: 'Windows Phone', version: found[1], family: 'other' };
  }
  if ((found = /\((?:iPhone|iPad|iPod)\b[^)]*?\bOS (\d+(?:_\d+)*) like Mac OS X/.exec(ua))) {
    const version = dotted(found[1]);
    const ipad = /\(iPad\b/.test(ua);
    return { name: ipad && majorOf(version) >= 13 ? 'iPadOS' : 'iOS', version, family: 'ios' };
  }
  if (/\((?:iPhone|iPad|iPod)\b/.test(ua)) {
    return { name: /\(iPad\b/.test(ua) ? 'iPadOS' : 'iOS', version: null, family: 'ios' };
  }
  if (
    (found = /\btvOS[ /]?([\d.]+)?/.exec(ua)) ||
    (found = /\bAppleTV[\d,]*\/([\d.]+)/.exec(ua)) ||
    (found = /\(Apple ?TV\b[^)]*?\bOS (\d+(?:_\d+)*) like Mac OS X/.exec(ua))
  ) {
    return { name: 'tvOS', version: found[1] ? dotted(found[1]) : null, family: 'tv' };
  }
  if ((found = /\bMac OS X(?: (\d+(?:[_.]\d+)*))?/.exec(ua)) && /\bMacintosh\b/.test(ua)) {
    const version = found[1] ? dotted(found[1]) : null;
    if (version?.startsWith('10.15')) {
      notes.push(
        'Browsers freeze the macOS version at 10.15.7 (Firefox at 10.15), so this Mac may run a later version.',
      );
    }
    return { name: 'macOS', version, family: 'mac' };
  }
  if ((found = /\bCrOS \w+ ([\d.]+)/.exec(ua))) {
    return { name: 'ChromeOS', version: found[1], family: 'chromeos' };
  }
  if ((found = /\b(?:OpenHarmony|HarmonyOS)[ /]?([\d.]+)?/.exec(ua))) {
    return { name: 'HarmonyOS', version: found[1] ?? null, family: 'android' };
  }
  if ((found = /\bKAIOS\/([\d.]+)/i.exec(ua))) {
    return { name: 'KaiOS', version: found[1], family: 'other' };
  }
  if ((found = /\bTizen[ /]?([\d.]+)?/.exec(ua))) {
    return { name: 'Tizen', version: found[1] ?? null, family: 'tv' };
  }
  if (/\b(?:Web0S|webOS)\b/i.test(ua)) {
    return { name: 'webOS', version: null, family: 'tv' };
  }
  if ((found = /\bRoku\/DVP-([\d.]+)/.exec(ua)) || /\bRoku\b/.test(ua)) {
    return { name: 'Roku OS', version: found?.[1] ?? null, family: 'tv' };
  }
  if ((found = /\bFire OS\/?([\d.]+)?/.exec(ua))) {
    return { name: 'Fire OS', version: found[1] ?? null, family: 'android' };
  }
  if ((found = /\bAndroid(?:[ /]([\d.]+))?/.exec(ua))) {
    return { name: 'Android', version: found[1] ?? null, family: 'android' };
  }
  if ((found = /\bPlayStation (?:4|5|Vita)[ /]?([\d.]+)?/.exec(ua))) {
    return { name: 'PlayStation system software', version: found[1] ?? null, family: 'console' };
  }
  if ((found = /\bWindows NT (\d+\.\d+)/.exec(ua))) {
    const version = WINDOWS_VERSIONS[found[1]] ?? `NT ${found[1]}`;
    if (found[1] === '10.0' && !/\bXbox\b/.test(ua)) {
      notes.push(
        'Windows 11 still says "Windows NT 10.0", so the string cannot tell Windows 10 from 11. The Sec-CH-UA-Platform-Version client hint can.',
      );
    }
    return { name: 'Windows', version, family: 'windows' };
  }
  if ((found = /\bWindows (98|95|ME|XP|CE)\b/.exec(ua))) {
    return { name: 'Windows', version: found[1], family: 'windows' };
  }
  if ((found = /\b(Ubuntu|Fedora|Debian|Linux Mint|openSUSE|Manjaro|Arch Linux|CentOS|Gentoo)\b(?:[/ ]([\d.]+))?/.exec(ua))) {
    return { name: found[1], version: found[2] ?? null, family: 'linux' };
  }
  if ((found = /\b(FreeBSD|OpenBSD|NetBSD)\b/.exec(ua))) {
    return { name: found[1], version: null, family: 'other' };
  }
  if (/\bLinux\b/.test(ua)) {
    return { name: 'Linux', version: null, family: 'linux' };
  }
  if ((found = /\bDarwin\/([\d.]+)/.exec(ua))) {
    notes.push('Darwin is the core of Apple\'s systems; its version follows the kernel, not iOS or macOS.');
    return { name: 'Darwin', version: found[1], family: 'other' };
  }
  return null;
}

function engineOf(ua: string, os: Os | null): Named | null {
  let found: RegExpExecArray | null;
  const webkit = /\bAppleWebKit\/([\d.]+\+?)/.exec(ua);

  if (os?.family === 'ios' && webkit) return { name: 'WebKit', version: webkit[1] };
  if ((found = /\bEdge\/([\d.]+)/.exec(ua))) return { name: 'EdgeHTML', version: found[1] };
  if ((found = /\bArkWeb\/([\d.]+)/.exec(ua))) return { name: 'ArkWeb', version: found[1] };
  if (webkit && (found = /\b(?:Headless)?Chrom(?:e|ium)\/(\d+)(?:\.[\d.]+)?/.exec(ua)) && Number(found[1]) >= 28) {
    return { name: 'Blink', version: /\/([\d.]+)/.exec(found[0])?.[1] ?? found[1] };
  }
  if ((found = /\brv:([\d.]+)\).*\bGecko\/\d/.exec(ua)) || (found = /\bGecko\/([\d.]+)\b.*\bFirefox\//.exec(ua))) {
    // Gecko/20100101 is a frozen date, not a version; Firefox names its engine version in rv:.
    const version = /^\d{8}$/.test(found[1]) ? null : found[1];
    return { name: 'Gecko', version };
  }
  if (webkit) return { name: 'WebKit', version: webkit[1] };
  if ((found = /\bTrident\/([\d.]+)/.exec(ua))) return { name: 'Trident', version: found[1] };
  if (/\bMSIE \d/.test(ua)) return { name: 'Trident', version: null };
  if ((found = /\bPresto\/([\d.]+)/.exec(ua))) return { name: 'Presto', version: found[1] };
  return null;
}

/** Reads a User-Agent string. Returns null for empty input. */
export function parseUserAgent(input: string): UserAgent | null {
  const ua = cleanUserAgent(input);
  if (ua === '') return null;

  const notes: string[] = [];
  let browser: Named | null = null;
  let kind: 'browser' | 'in-app' | 'bot' | 'client' | null = null;

  const bot = match(BOTS, ua);
  const generic = bot ? null : /\b([A-Za-z][\w.-]*?(?:bot|crawler|spider))(?:[/ ;)]|$)(?:(\d+(?:\.\d+)*))?/i.exec(ua);
  if (bot) {
    browser = { name: bot.rule.name, version: bot.version };
    kind = 'bot';
  } else if (generic && !/^cubot$/i.test(generic[1])) {
    browser = { name: generic[1], version: generic[2] ?? null };
    kind = 'bot';
  } else {
    const client = match(CLIENTS, ua);
    if (client && !/^Mozilla\//.test(ua)) {
      browser = { name: client.rule.name, version: client.version };
      kind = 'client';
    }
  }
  if (!kind) {
    const app = match(IN_APP, ua);
    if (app) {
      browser = { name: app.rule.name, version: app.version };
      kind = 'in-app';
      notes.push(`This is the in-app browser of ${app.rule.name}, built on the system's web view.`);
    }
  }
  if (!kind) {
    const found = match(BROWSERS, ua);
    if (found) {
      browser = { name: found.rule.name, version: found.version };
      kind = 'browser';
      if (found.rule.note) notes.push(found.rule.note);
    }
  }

  const os = osOf(ua, notes);

  if (kind === 'browser' && browser) {
    if (browser.name === 'Chrome' && /;\s*wv\)/.test(ua)) {
      browser = { name: 'Android WebView', version: browser.version };
      notes.push('The "wv" token marks a web view inside an Android app.');
    } else if (browser.name === 'Safari' && os?.family === 'android') {
      browser = { name: 'Android Browser', version: browser.version };
    }
  }
  if (!kind && /\bAppleWebKit\//.test(ua) && !/\bSafari\//.test(ua)) {
    if (os?.family === 'ios') {
      browser = { name: 'WebView (iOS app)', version: null };
      kind = 'browser';
      notes.push('WebKit without a Safari token usually means a web view inside an app that does not name itself.');
    } else if (os?.family === 'mac') {
      browser = { name: 'WebView (Mac app)', version: null };
      kind = 'browser';
    }
  }

  const engine = kind === 'client' ? null : engineOf(ua, os);
  if (kind === 'browser' && os?.family === 'ios' && browser && !['Safari', 'WebView (iOS app)'].includes(browser.name)) {
    notes.push("Browsers on iOS and iPadOS use Apple's WebKit engine, whatever their name.");
  }

  // Chromium browsers send their major version only, with the rest as zeros.
  const chrome = /\bChrome\/(\d+)\.0\.0\.0\b/.exec(ua);
  if (chrome && engine?.name === 'Blink') {
    notes.push(
      'Only the major Chromium version is real: Chromium browsers send the rest as 0.0.0 (User-Agent reduction). Client Hints can give the full version.',
    );
  }

  // Device.
  let type: DeviceType | null = null;
  let vendor: string | null = null;
  let model: string | null = null;

  const special = TVS_AND_CONSOLES.find((candidate) => candidate.pattern.test(ua));
  if (special) {
    ({ type, vendor, model } = special);
  } else if (os?.family === 'ios') {
    vendor = 'Apple';
    const identifier = /\b((?:iPhone|iPad|iPod)\d+,\d+)\b/.exec(ua);
    if (/\(iPad\b/.test(ua)) {
      type = 'tablet';
      model = 'iPad';
    } else if (/\(iPod\b/.test(ua)) {
      type = 'phone';
      model = 'iPod touch';
    } else {
      type = 'phone';
      model = 'iPhone';
    }
    if (identifier) model = identifier[1];
  } else if (os?.family === 'mac') {
    type = 'desktop';
    vendor = 'Apple';
    model = 'Mac';
    if (/\bIntel Mac OS X\b/.test(ua)) {
      notes.push('Macs with Apple silicon also say "Intel", so the processor is not stated.');
    }
    if (engine?.name === 'WebKit' && kind !== 'bot') {
      notes.push(
        'iPadOS Safari asks for desktop websites by default and then sends a Mac string like this one, so this may be an iPad.',
      );
    }
  } else if (os?.family === 'android') {
    model = androidModel(ua);
    if (model === 'K') {
      model = null;
      if (os.version === '10') {
        os.version = null;
        notes.push(
          'Chromium browsers send "Android 10; K" in place of the real Android version and model (User-Agent reduction), so neither is stated.',
        );
      }
    }
    if (model) vendor = ANDROID_VENDORS.find(([pattern]) => pattern.test(model ?? ''))?.[1] ?? null;
    if (/\bKF[A-Z]{2,4}\b/.test(model ?? '')) {
      type = 'tablet';
      model = `Fire tablet (${model})`;
    } else {
      type = /\bMobile\b/.test(ua) ? 'phone' : 'tablet';
    }
  } else if (os?.name === 'Windows Phone' || os?.name === 'KaiOS') {
    type = 'phone';
  } else if (os?.family === 'windows' || os?.family === 'linux' || os?.family === 'chromeos' || os?.family === 'other') {
    type = os.name === 'Darwin' ? null : 'desktop';
  } else if (os?.family === 'tv') {
    type = 'tv';
  }
  if (kind === 'bot') {
    type = 'bot';
    notes.unshift(
      'This string names a bot. Anyone can send it: a real crawler is confirmed by a reverse DNS lookup of its IP address, not by this string.',
    );
  } else if (kind === 'client') {
    type = 'client';
    notes.unshift('This string comes from a command-line tool or a programming library, not a browser.');
  } else if (browser?.name === 'Headless Chrome') {
    type = 'bot';
  }

  // iOS 26 froze the version that Safari and web views send at 18.6 or 18.7. Safari's own version still follows the
  // system, but a web view in an app does not send one.
  const frozen = os?.family === 'ios' ? /^18\.[67]/.exec(os.version ?? '') : null;
  if (os && frozen) {
    const safari = /\bVersion\/(\d+)/.exec(ua);
    if (safari && Number(safari[1]) >= 26) {
      notes.push(
        `Since version 26, iOS and iPadOS keep saying ${frozen[0]} (the version is frozen); Version/${safari[1]} suggests ${os.name} ${safari[1]}.`,
      );
    } else if (!safari) {
      notes.push(
        `Since version 26, iOS and iPadOS keep saying 18.6 or 18.7 (the version is frozen), so this device may run a newer version than ${frozen[0]}.`,
      );
    }
  }

  const { cpu, note: cpuNote } = os?.family === 'mac' || os?.family === 'ios' ? { cpu: null } : cpuOf(ua);
  if (cpuNote) notes.push(cpuNote);

  const recognised = browser !== null || engine !== null || os !== null || type !== null || cpu !== null;

  return {
    browser,
    engine,
    os: os ? { name: os.name, version: os.version } : null,
    device: { type, vendor, model },
    cpu,
    notes,
    recognised,
  };
}

/** Example strings, in the shapes documented by the browser makers and crawler operators. */
export const SAMPLES: readonly { label: string; value: string }[] = [
  {
    label: 'Safari on iPhone',
    value:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  },
  {
    label: 'Chrome on Windows',
    value:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  },
  {
    label: 'Edge on macOS',
    value:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  },
  {
    label: 'Firefox on Linux',
    value: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  },
  {
    label: 'Samsung Internet on Android',
    value:
      'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
  },
  {
    label: 'Googlebot (smartphone)',
    value:
      'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.204 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  },
  {
    label: 'curl',
    value: 'curl/8.7.1',
  },
];
