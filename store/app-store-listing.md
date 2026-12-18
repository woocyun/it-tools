# App Store listing

The text for the App Store Connect fields of IT Tools 1.0. Each limit is Apple's.

## App information

| Field | Value |
| --- | --- |
| Name (30) | IT Tools |
| Name, if "IT Tools" is taken | IT Tools – Offline Toolbox |
| Subtitle (30) | Offline utilities for IT work |
| Primary category | Developer Tools |
| Secondary category | Utilities |
| Content rights | Yes, it contains third-party content, and you have the rights to use it: the bundled data sets (emoji, word lists, MIME types, MAC vendors, phone metadata, FIGlet fonts) are under open licenses, listed in Settings → Acknowledgments |
| Age rating | Answer None or No to every question; the result is 4+. No web access: the web views load nothing from the internet |
| Price | Free, in every country and region |
| EU Digital Services Act | Not a trader |

Other subtitles to choose from:

- `JSON, hashes, subnets & more`
- `Developer utilities, offline`
- `82 offline developer utilities` (the number goes stale as tools are added)

## Version 1.0

### Promotional text (170)

```
82 small tools for developers and IT work: JSON, YAML, hashes, UUIDs, subnets, JWTs, regex and more. Everything runs on your iPhone, with no ads, accounts or tracking.
```

### Keywords (100)

Comma-separated with no spaces. Words already in the name or subtitle are left out, because the App Store searches those anyway.

```
json,yaml,base64,hash,uuid,jwt,regex,subnet,ipv4,cidr,qr,password,converter,sha256,bcrypt,cron,totp
```

### Description (4000)

```
IT Tools is a toolbox of 82 small utilities for developers and anyone who works in IT. Format JSON, decode a JWT, work out a subnet, hash a string or make a UUID, right on your iPhone.

Everything runs on the device. IT Tools has no accounts, ads, analytics or tracking, and it makes no network requests: it works the same without a connection, and nothing you type or paste leaves your phone.

THE TOOLS

Converters: JSON, YAML, TOML and XML to one another, JSON to CSV, Base64 text and files, Markdown to HTML, colors, dates and times, number bases, Roman numerals, letter case, lists, and text to binary, Unicode or the NATO alphabet.

Crypto: MD5 and SHA hashes, HMAC, bcrypt, AES-256 text encryption, RSA key pairs, tokens, UUIDs and ULIDs, BIP39 phrases, a password strength analyzer and a PDF signature checker.

Development: JSON and XML formatters, a YAML viewer, SQL prettify, a regex tester and cheatsheet, a crontab generator, a chmod calculator, docker run to Docker Compose, a Git cheatsheet, random ports and an email normalizer.

Web: URL parser and encoder, JWT parser, TOTP and HOTP codes, HTTP status codes, MIME types, HTML entities, a user agent parser, meta tags, slugs, basic auth headers, a Safe Links decoder, JSON diff and device information.

Network: IPv4 subnet calculator, range expander and address converter, IPv6 ULA generator, and a MAC address generator and vendor lookup.

Text: text diff, text statistics, ASCII art, an emoji picker, lorem ipsum, numeronyms and a string obfuscator.

Images: QR codes, Wi-Fi QR codes and SVG placeholders.

Math and measurement: a math evaluator, percentages, random numbers, an ETA calculator, a temperature converter and a stopwatch with laps.

Data: an IBAN validator and a phone number parser and formatter.

MADE FOR THE PHONE

• Find any tool by name, or browse by category or from A to Z
• Mark the tools you use most as favorites
• Copy results with a tap
• Light and dark appearance, following the system or your choice

FREE AND OPEN SOURCE

IT Tools is free, with no in-app purchases. Its source code is on GitHub under the MIT license.
```

### Copyright

```
2026 The IT Tools for iOS contributors
```

This matches LICENSE. Your own name works too; Apple shows the field as written, after a ©.

### URLs

| Field | URL |
| --- | --- |
| Support URL | https://github.com/woocyun/it-tools/blob/main/SUPPORT.md |
| Privacy policy URL | https://github.com/woocyun/it-tools/blob/main/PRIVACY.md |
| Marketing URL (optional) | https://github.com/woocyun/it-tools |

## App Privacy

Data collection: **No, we do not collect data from this app.** The label then reads "Data Not Collected".

## App Review

Sign-in required: no.

Notes for the reviewer:

```
IT Tools needs no account or sign-in, and every tool works offline: the app makes no network requests.

Some tools to try: JSON formatter (Development), Hash text and Text encryption (Crypto), IPv4 subnet calculator (Network) and QR code generator (Images). The search field on the Tools tab finds any tool by name.

The PDF signature checker and the Base64 file converter open a file picked from Files; any PDF works. The Markdown to HTML and SVG placeholder previews are shown in a web view built from local content, which loads nothing from the internet.

Text encryption uses AES-256-GCM with a passphrase, from Apple's CryptoKit; its OpenSSL-compatible mode uses AES-256-CBC from CommonCrypto. The app has no encryption of its own, so it needs no export compliance documentation.
```
