import { cleanUserAgent, parseUserAgent, SAMPLES, type DeviceType } from './user-agent';

type Expected = {
  browser?: string | null;
  browserVersion?: string | null;
  engine?: string | null;
  engineVersion?: string | null;
  os?: string | null;
  osVersion?: string | null;
  type?: DeviceType | null;
  vendor?: string | null;
  model?: string | null;
  cpu?: string | null;
  note?: RegExp;
};

// Strings in the shapes published by browser makers, platform documentation and crawler operators.
const CASES: [string, string, Expected][] = [
  [
    'Safari on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    { browser: 'Safari', browserVersion: '17.4', engine: 'WebKit', engineVersion: '605.1.15', os: 'iOS', osVersion: '17.4', type: 'phone', vendor: 'Apple', model: 'iPhone', cpu: null },
  ],
  [
    'Safari 26 on iPhone with the frozen system version',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
    { browser: 'Safari', browserVersion: '26.0', os: 'iOS', osVersion: '18.6', note: /suggests iOS 26/ },
  ],
  [
    'web view in an iPhone app with the frozen system version',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    { engine: 'WebKit', os: 'iOS', osVersion: '18.7', type: 'phone', note: /may run a newer version than 18\.7/ },
  ],
  [
    'Safari on iPad (mobile site)',
    'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
    { browser: 'Safari', os: 'iPadOS', osVersion: '16.6', type: 'tablet', vendor: 'Apple', model: 'iPad' },
  ],
  [
    'Safari on iPad before iPadOS',
    'Mozilla/5.0 (iPad; CPU OS 12_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1',
    { os: 'iOS', osVersion: '12.4', type: 'tablet' },
  ],
  [
    'Safari on iPod touch',
    'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1',
    { os: 'iOS', osVersion: '15.7', model: 'iPod touch', type: 'phone' },
  ],
  [
    'Safari on macOS (or an iPad asking for desktop sites)',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    { browser: 'Safari', browserVersion: '17.4', engine: 'WebKit', os: 'macOS', osVersion: '10.15.7', type: 'desktop', vendor: 'Apple', model: 'Mac', cpu: null, note: /may be an iPad/ },
  ],
  [
    'Chrome on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1',
    { browser: 'Chrome', browserVersion: '123.0.6312.52', engine: 'WebKit', os: 'iOS', type: 'phone', note: /use Apple's WebKit/ },
  ],
  [
    'Firefox on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.1.15',
    { browser: 'Firefox', browserVersion: '124.0', engine: 'WebKit' },
  ],
  [
    'Edge on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 EdgiOS/123.0.2420.56 Mobile/15E148 Safari/604.1',
    { browser: 'Microsoft Edge', browserVersion: '123.0.2420.56', engine: 'WebKit' },
  ],
  [
    'Web view in an iOS app',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    { browser: 'WebView (iOS app)', browserVersion: null, engine: 'WebKit', os: 'iOS', type: 'phone' },
  ],
  [
    'Chrome on Windows (reduced)',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    { browser: 'Chrome', browserVersion: '131.0.0.0', engine: 'Blink', engineVersion: '131.0.0.0', os: 'Windows', osVersion: '10 or 11', type: 'desktop', vendor: null, model: null, cpu: 'x86-64', note: /User-Agent reduction/ },
  ],
  [
    'Chrome on Windows 7, 32-bit on 64-bit',
    'Mozilla/5.0 (Windows NT 6.1; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/49.0.2623.112 Safari/537.36',
    { browser: 'Chrome', browserVersion: '49.0.2623.112', os: 'Windows', osVersion: '7', cpu: 'x86-64', note: /WOW64/ },
  ],
  [
    'Chrome on macOS',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    { browser: 'Chrome', engine: 'Blink', os: 'macOS', osVersion: '10.15.7', type: 'desktop', cpu: null, note: /Apple silicon/ },
  ],
  [
    'Chrome on Linux',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    { browser: 'Chrome', os: 'Linux', osVersion: null, type: 'desktop', cpu: 'x86-64' },
  ],
  [
    'Chrome on ChromeOS',
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    { browser: 'Chrome', os: 'ChromeOS', osVersion: '14541.0.0', type: 'desktop', cpu: 'x86-64' },
  ],
  [
    'Chrome on Android (reduced)',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    { browser: 'Chrome', engine: 'Blink', os: 'Android', osVersion: null, type: 'phone', vendor: null, model: null, note: /Android 10; K/ },
  ],
  [
    'Chrome on a Pixel (full string)',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.230 Mobile Safari/537.36',
    { browser: 'Chrome', browserVersion: '120.0.6099.230', os: 'Android', osVersion: '14', type: 'phone', vendor: 'Google', model: 'Pixel 8' },
  ],
  [
    'Chrome on a Samsung tablet',
    'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    { os: 'Android', osVersion: '13', type: 'tablet', vendor: 'Samsung', model: 'SM-X700' },
  ],
  [
    'Chrome on a Xiaomi phone',
    'Mozilla/5.0 (Linux; Android 12; 2201116SG) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.5615.135 Mobile Safari/537.36',
    { vendor: 'Xiaomi', model: '2201116SG', type: 'phone' },
  ],
  [
    'Chrome on a Motorola phone with a build number',
    'Mozilla/5.0 (Linux; Android 11; moto g(30) Build/RRMS31.Q1-27-34) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.5481.153 Mobile Safari/537.36',
    { vendor: 'Motorola', model: 'moto g(30)' },
  ],
  [
    'Android WebView',
    'Mozilla/5.0 (Linux; Android 13; SM-G991B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36',
    { browser: 'Android WebView', browserVersion: '120.0.6099.144', engine: 'Blink', vendor: 'Samsung', model: 'SM-G991B', type: 'phone', note: /"wv"/ },
  ],
  [
    'Old Android Browser',
    'Mozilla/5.0 (Linux; U; Android 4.0.3; ko-kr; LG-L160L Build/IML74K) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Mobile Safari/534.30',
    { browser: 'Android Browser', browserVersion: '4.0', engine: 'WebKit', engineVersion: '534.30', osVersion: '4.0.3', vendor: 'LG', model: 'LG-L160L', type: 'phone' },
  ],
  [
    'Samsung Internet',
    'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
    { browser: 'Samsung Internet', browserVersion: '23.0', engine: 'Blink', engineVersion: '115.0.0.0', vendor: 'Samsung', model: 'SM-S901B', type: 'phone' },
  ],
  [
    'Edge on Windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    { browser: 'Microsoft Edge', browserVersion: '131.0.0.0', engine: 'Blink', os: 'Windows', type: 'desktop' },
  ],
  [
    'Edge on Android',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 EdgA/120.0.0.0',
    { browser: 'Microsoft Edge', type: 'phone' },
  ],
  [
    'Legacy Edge',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.102 Safari/537.36 Edge/18.19582',
    { browser: 'Microsoft Edge (legacy)', browserVersion: '18.19582', engine: 'EdgeHTML', engineVersion: '18.19582', note: /EdgeHTML/ },
  ],
  [
    'Opera on Windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0',
    { browser: 'Opera', browserVersion: '106.0.0.0', engine: 'Blink' },
  ],
  [
    'Opera with Presto',
    'Opera/9.80 (Windows NT 6.1; U; en) Presto/2.12.388 Version/12.16',
    { browser: 'Opera', browserVersion: '12.16', engine: 'Presto', engineVersion: '2.12.388', os: 'Windows', osVersion: '7', type: 'desktop' },
  ],
  [
    'Opera Mini',
    'Opera/9.80 (J2ME/MIDP; Opera Mini/9.80 (S60; SymbOS; Opera Mobi/23.348; U; en) Presto/2.5.25 Version/10.54',
    { browser: 'Opera Mini', browserVersion: '9.80', engine: 'Presto' },
  ],
  [
    'Vivaldi',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Vivaldi/6.5.3206.53',
    { browser: 'Vivaldi', browserVersion: '6.5.3206.53' },
  ],
  [
    'Yandex Browser',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 YaBrowser/23.11.0.0 Safari/537.36',
    { browser: 'Yandex Browser', browserVersion: '23.11.0.0' },
  ],
  [
    'Firefox on Windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
    { browser: 'Firefox', browserVersion: '133.0', engine: 'Gecko', engineVersion: '133.0', os: 'Windows', osVersion: '10 or 11', type: 'desktop', cpu: 'x86-64', note: /Windows 10 from 11/ },
  ],
  [
    'Firefox on macOS',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
    { browser: 'Firefox', engine: 'Gecko', os: 'macOS', osVersion: '10.15', type: 'desktop', note: /freeze the macOS version/ },
  ],
  [
    'Firefox on Ubuntu',
    'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
    { browser: 'Firefox', os: 'Ubuntu', type: 'desktop', cpu: 'x86-64' },
  ],
  [
    'Firefox on Android',
    'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
    { browser: 'Firefox', engine: 'Gecko', engineVersion: '133.0', os: 'Android', osVersion: '14', type: 'phone', model: null },
  ],
  [
    'Firefox on an Android tablet',
    'Mozilla/5.0 (Android 14; Tablet; rv:133.0) Gecko/133.0 Firefox/133.0',
    { type: 'tablet' },
  ],
  [
    'Internet Explorer 11',
    'Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko',
    { browser: 'Internet Explorer', browserVersion: '11.0', engine: 'Trident', engineVersion: '7.0' },
  ],
  [
    'Internet Explorer 9',
    'Mozilla/5.0 (compatible; MSIE 9.0; Windows NT 6.1; Trident/5.0)',
    { browser: 'Internet Explorer', browserVersion: '9.0', engine: 'Trident', os: 'Windows', osVersion: '7' },
  ],
  [
    'Windows XP',
    'Mozilla/5.0 (Windows NT 5.1; rv:52.0) Gecko/20100101 Firefox/52.0',
    { os: 'Windows', osVersion: 'XP' },
  ],
  [
    'Windows on ARM',
    'Mozilla/5.0 (Windows NT 10.0; ARM64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    { cpu: 'ARM64' },
  ],
  [
    'Chrome on Linux on ARM',
    'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    { cpu: 'ARM64' },
  ],
  [
    'Raspberry Pi',
    'Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/92.0.4515.98 Safari/537.36',
    { cpu: 'ARM' },
  ],
  [
    'Firefox on 32-bit Linux',
    'Mozilla/5.0 (X11; Linux i686; rv:109.0) Gecko/20100101 Firefox/115.0',
    { cpu: 'x86' },
  ],
  [
    'Silk on a Fire tablet',
    'Mozilla/5.0 (Linux; Android 9; KFMAWI) AppleWebKit/537.36 (KHTML, like Gecko) Silk/120.4.1 like Chrome/120.0.6099.230 Safari/537.36',
    { browser: 'Silk', engine: 'Blink', vendor: 'Amazon', type: 'tablet', model: 'Fire tablet (KFMAWI)' },
  ],
  [
    'Electron app',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.291 Electron/28.3.3 Safari/537.36',
    { browser: 'Electron', browserVersion: '28.3.3', engine: 'Blink' },
  ],
  [
    'Instagram on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 323.0.3.23.54 (iPhone14,5; iOS 17_4; en_US; en; scale=3.00; 1170x2532; 580786960)',
    { browser: 'Instagram', browserVersion: '323.0.3.23.54', engine: 'WebKit', os: 'iOS', osVersion: '17.4', model: 'iPhone14,5', note: /in-app browser of Instagram/ },
  ],
  [
    'Instagram on Android',
    'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A.240205.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/122.0.6261.64 Mobile Safari/537.36 Instagram 321.0.0.39.106 Android (34/14; 420dpi; 1080x2400; Google/google; Pixel 7; panther; panther; en_US; 577210397)',
    { browser: 'Instagram', engine: 'Blink', vendor: 'Google', model: 'Pixel 7' },
  ],
  [
    'Facebook on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/455.0.0.39.109;FBBV/582150318;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]',
    { browser: 'Facebook', browserVersion: '455.0.0.39.109', os: 'iOS' },
  ],
  [
    'Facebook on Android',
    'Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/121.0.6167.178 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/451.0.0.45.109;]',
    { browser: 'Facebook', browserVersion: '451.0.0.45.109', vendor: 'Samsung' },
  ],
  [
    'Messenger on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/440.0.0.30.106;FBBV/543547945;FBDV/iPhone13,2;FBMD/iPhone;FBSN/iOS;FBSV/16.6;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/0]',
    { browser: 'Facebook Messenger', browserVersion: '440.0.0.30.106' },
  ],
  [
    'Threads',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 323.0.0.20.86 (iPhone15,2; iOS 17_4; en_US; en; scale=3.00; 1179x2556; 581005567)',
    { browser: 'Threads', browserVersion: '323.0.0.20.86' },
  ],
  [
    'TikTok',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US',
    { browser: 'TikTok', browserVersion: '34.1.0' },
  ],
  [
    'Snapchat',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/13.10.0.34 (like Safari/8618.1.15.10.15, panda)',
    { browser: 'Snapchat', browserVersion: '13.10.0.34' },
  ],
  [
    'LinkedIn',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.29.6735',
    { browser: 'LinkedIn' },
  ],
  [
    'Pinterest',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [Pinterest/iOS]',
    { browser: 'Pinterest' },
  ],
  [
    'LINE',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.3.0',
    { browser: 'LINE', browserVersion: '14.3.0' },
  ],
  [
    'WeChat',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.47(0x18002f2c) NetType/WIFI Language/en',
    { browser: 'WeChat', browserVersion: '8.0.47' },
  ],
  [
    'Google app',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/306.0.614587003 Mobile/15E148 Safari/604.1',
    { browser: 'Google app', browserVersion: '306.0.614587003' },
  ],
  [
    'Xbox',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/48.0.2564.82 Safari/537.36 Edge/20.02',
    { type: 'console', vendor: 'Microsoft', model: 'Xbox Series X', engine: 'EdgeHTML' },
  ],
  [
    'PlayStation 5',
    'Mozilla/5.0 (PlayStation; PlayStation 5/2.26) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.0 Safari/605.1.15',
    { type: 'console', vendor: 'Sony', model: 'PlayStation 5', os: 'PlayStation system software', osVersion: '2.26', engine: 'WebKit' },
  ],
  [
    'PlayStation 4',
    'Mozilla/5.0 (PlayStation 4 5.55) AppleWebKit/601.2 (KHTML, like Gecko)',
    { type: 'console', model: 'PlayStation 4', osVersion: '5.55' },
  ],
  [
    'Nintendo Switch',
    'Mozilla/5.0 (Nintendo Switch; WifiWebAuthApplet) AppleWebKit/606.4 (KHTML, like Gecko) NF/6.0.1.15.4 NintendoBrowser/5.1.0.20393',
    { browser: 'Nintendo Browser', type: 'console', vendor: 'Nintendo', model: 'Switch' },
  ],
  [
    'Samsung smart TV',
    'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) 76.0.3809.146/6.0 TV Safari/537.36',
    { os: 'Tizen', osVersion: '6.0', type: 'tv', vendor: 'Samsung', engine: 'WebKit' },
  ],
  [
    'LG smart TV',
    'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Safari/537.36 WebAppManager',
    { os: 'webOS', type: 'tv', vendor: 'LG', engine: 'Blink' },
  ],
  [
    'Fire TV',
    'Mozilla/5.0 (Linux; Android 9; AFTKA Build/PS7633.3445N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36',
    { type: 'tv', vendor: 'Amazon', model: 'Fire TV', os: 'Android', browser: 'Android WebView' },
  ],
  [
    'Chromecast',
    'Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/89.0.4389.0 Safari/537.36 CrKey/1.56.500000 DeviceType/Chromecast',
    { type: 'tv', vendor: 'Google', model: 'Chromecast' },
  ],
  [
    'Apple TV',
    'AppleTV11,1/11.1',
    { os: 'tvOS', osVersion: '11.1', type: 'tv', vendor: 'Apple' },
  ],
  [
    'Roku',
    'Roku/DVP-12.0 (12.0.0.4182-88)',
    { os: 'Roku OS', osVersion: '12.0', type: 'tv', vendor: 'Roku' },
  ],
  [
    'Googlebot (desktop)',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    { browser: 'Googlebot', browserVersion: '2.1', type: 'bot', note: /reverse DNS/ },
  ],
  [
    'Googlebot (smartphone)',
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.204 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    { browser: 'Googlebot', type: 'bot', os: 'Android', osVersion: '6.0.1', engine: 'Blink', model: 'Nexus 5X' },
  ],
  [
    'Bingbot',
    'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
    { browser: 'Bingbot', browserVersion: '2.0', type: 'bot' },
  ],
  [
    'DuckDuckBot',
    'DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)',
    { browser: 'DuckDuckBot', browserVersion: '1.1', type: 'bot' },
  ],
  [
    'Baiduspider',
    'Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)',
    { browser: 'Baiduspider', type: 'bot' },
  ],
  [
    'YandexBot',
    'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
    { browser: 'YandexBot', browserVersion: '3.0', type: 'bot' },
  ],
  [
    'Applebot',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
    { browser: 'Applebot', type: 'bot' },
  ],
  [
    'Facebook crawler',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    { browser: 'Facebook crawler', browserVersion: '1.1', type: 'bot' },
  ],
  [
    'Twitterbot',
    'Twitterbot/1.0',
    { browser: 'Twitterbot', type: 'bot' },
  ],
  [
    'Slackbot',
    'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    { browser: 'Slackbot', browserVersion: '1.0', type: 'bot' },
  ],
  [
    'GPTBot',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
    { browser: 'GPTBot', browserVersion: '1.2', type: 'bot' },
  ],
  [
    'ClaudeBot',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    { browser: 'ClaudeBot', type: 'bot' },
  ],
  [
    'An unlisted crawler',
    'Mozilla/5.0 (compatible; ExampleCrawler/3.2; +https://example.com/crawler)',
    { browser: 'ExampleCrawler', browserVersion: '3.2', type: 'bot' },
  ],
  [
    'Headless Chrome',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.6099.109 Safari/537.36',
    { browser: 'Headless Chrome', engine: 'Blink', engineVersion: '120.0.6099.109', type: 'bot', note: /automation/ },
  ],
  [
    'curl',
    'curl/8.7.1',
    { browser: 'curl', browserVersion: '8.7.1', engine: null, os: null, type: 'client', note: /command-line tool/ },
  ],
  ['Wget', 'Wget/1.21.4', { browser: 'Wget', type: 'client' }],
  ['Python Requests', 'python-requests/2.31.0', { browser: 'Python Requests', browserVersion: '2.31.0', type: 'client' }],
  ['Go', 'Go-http-client/2.0', { browser: 'Go', type: 'client' }],
  ['OkHttp', 'okhttp/4.12.0', { browser: 'OkHttp', type: 'client' }],
  ['Postman', 'PostmanRuntime/7.36.3', { browser: 'Postman', type: 'client' }],
  [
    'An iOS app using CFNetwork',
    'ExampleApp/1.0 CFNetwork/1494.0.7 Darwin/23.4.0',
    { browser: 'CFNetwork', browserVersion: '1494.0.7', os: 'Darwin', osVersion: '23.4.0', type: 'client' },
  ],
  [
    'HarmonyOS',
    'Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36 ArkWeb/4.1.6.1 Mobile',
    { os: 'HarmonyOS', osVersion: '5.0', engine: 'ArkWeb', type: 'phone' },
  ],
  [
    'Windows Phone',
    'Mozilla/5.0 (Windows Phone 10.0; Android 6.0.1; Microsoft; Lumia 950) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/52.0.2743.116 Mobile Safari/537.36 Edge/15.15063',
    { os: 'Windows Phone', osVersion: '10.0', type: 'phone', engine: 'EdgeHTML' },
  ],
];

describe('parseUserAgent', () => {
  it.each(CASES)('reads %s', (_label, ua, expected) => {
    const result = parseUserAgent(ua);
    expect(result).not.toBeNull();
    if (!result) return;
    const actual = {
      browser: result.browser?.name ?? null,
      browserVersion: result.browser?.version ?? null,
      engine: result.engine?.name ?? null,
      engineVersion: result.engine?.version ?? null,
      os: result.os?.name ?? null,
      osVersion: result.os?.version ?? null,
      type: result.device.type,
      vendor: result.device.vendor,
      model: result.device.model,
      cpu: result.cpu,
    };
    const { note, ...fields } = expected;
    expect(actual).toMatchObject(fields);
    if (note) expect(result.notes.join('\n')).toMatch(note);
    expect(result.recognised).toBe(true);
  });

  it('returns null for empty input', () => {
    expect(parseUserAgent('')).toBeNull();
    expect(parseUserAgent('  \n ')).toBeNull();
  });

  it('recognises nothing in garbage', () => {
    for (const text of ['hello world', '12345', '{"a": 1}', 'Mozilla/5.0', '()()(;;;)', 'x'.repeat(5000)]) {
      const result = parseUserAgent(text);
      expect(result?.recognised).toBe(false);
      expect(result?.browser).toBeNull();
      expect(result?.os).toBeNull();
      expect(result?.device).toEqual({ type: null, vendor: null, model: null });
    }
  });

  it('does not take a phone brand for a bot', () => {
    const result = parseUserAgent(
      'Mozilla/5.0 (Linux; Android 9; CUBOT) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.4896.127 Mobile Safari/537.36',
    );
    expect(result?.device.type).toBe('phone');
    expect(result?.browser?.name).toBe('Chrome');
  });

  it('stays quick on long, hostile input', () => {
    const inputs = [
      'Mozilla/5.0 ('.repeat(2000),
      `${'a'.repeat(20000)}bot`,
      `Opera/9.80 ${'Version/1 '.repeat(2000)}`,
      `(${'; '.repeat(10000)})`,
      `rv:1)${' Gecko'.repeat(5000)}`,
    ];
    const start = Date.now();
    for (const input of inputs) parseUserAgent(input);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('reads every sample', () => {
    for (const sample of SAMPLES) {
      expect(parseUserAgent(sample.value)?.recognised).toBe(true);
    }
  });
});

describe('cleanUserAgent', () => {
  it('removes a header name, quotes and line breaks', () => {
    expect(cleanUserAgent('User-Agent: curl/8.7.1')).toBe('curl/8.7.1');
    expect(cleanUserAgent('user-agent:curl/8.7.1')).toBe('curl/8.7.1');
    expect(cleanUserAgent('"Mozilla/5.0 (X11; Linux x86_64)"')).toBe('Mozilla/5.0 (X11; Linux x86_64)');
    expect(cleanUserAgent('Mozilla/5.0\n(X11;\r\nLinux x86_64)')).toBe('Mozilla/5.0 (X11; Linux x86_64)');
  });
});

describe('the frozen iOS version', () => {
  const frozenNote = /the version is frozen/;
  const notes = (ua: string) => parseUserAgent(ua)?.notes.join('\n') ?? '';

  it('is not mentioned for Safari 18, whose own version says the system is not newer', () => {
    expect(
      notes('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'),
    ).not.toMatch(frozenNote);
  });

  it('is not mentioned for other iOS versions', () => {
    expect(
      notes('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'),
    ).not.toMatch(frozenNote);
  });
});
