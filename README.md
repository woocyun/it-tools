# IT Tools for iOS

A free, offline toolbox of small utilities for developers and people who work in IT, as a native iOS app.

Every tool runs on the device. The app has no accounts, ads or analytics, collects no data and makes no network requests.

## Tools

| Tool | Category | What it does |
| --- | --- | --- |
| Device information | Web | Shows what the app can read about this device and its settings, entirely on the device: the model name and identifier, device type, memory, CPU architecture and whether it is a simulator; the system name, version and build; the screen size in points and pixels, scale, orientation, safe-area insets, dark mode and the text size setting with its font scale; the preferred languages in order, region, calendar, first day of the week, time zone and its current UTC offset, 12- or 24-hour clock, measurement system, temperature unit, decimal and grouping separators (spaces named, since they cannot be seen), currency and text direction; the app's version and build, whether it runs in Expo Go, the Expo SDK and the JavaScript engine (Hermes and its version); the accessibility settings React Native can read (VoiceOver, Reduce Motion, Reduce Transparency, Bold Text, Increase Contrast, Grayscale and Classic Invert); the battery level, state and Low Power Mode where the device reports them; and the app's web view user agent, read from an empty page with no network request; values follow changes as they happen (dark mode, text size, accessibility settings, battery); each value copies with a tap and Copy all copies a plain-text summary for bug reports; it never reads the device name (on iOS usually the owner's name), the advertising ID or the vendor ID, and nothing is collected or sent |
| ASCII art text | Text | Draws text as large banner letters made of characters, as the `figlet` command does, as you type: ten of FIGlet's own fonts (Standard, Big, Slant, Small, Small Slant, Shadow, Block, Lean, Script and Mini); each font's own layout, or letters at full width, fitted until they touch or smushed together by the font's smushing rules (equal characters, underscores, hierarchy, opposite pairs, big X and hardblanks, or universal overlapping); no line limit, or lines of at most 40, 60 or 80 columns broken at spaces as FIGlet breaks them; shown in a monospaced view that scrolls sideways so wide art does not wrap, and copied with one tap without trailing spaces; a new line in the text starts a new banner; the fonts draw printable ASCII and Ä Ö Ü ä ö ü ß, and other characters are drawn as `?` with a note naming them; the FIGfont reader and renderer are the app's own and give the same output as `figlet` 2.2.5 |
| Chronometer | Measurement | A stopwatch with laps: start, pause, resume, reset and lap with large buttons; shows the time as `h:mm:ss.cc` in large monospaced digits, rounded down to the hundredth, with the current lap under it; lists each lap's time and the total at its end, newest first, marks the fastest and slowest once there are three laps, and copies all laps as text; measures from a monotonic clock (`performance.now()`, with time the phone spent asleep added back) rather than counting ticks, so the time stays right when the display skips frames or the app is briefly in the background; keeps the screen awake while running; it does not run in the background, so leaving the screen or quitting the app loses the time |
| MIME types | Web | Looks up media (MIME) types offline in both directions: type an extension (`.webp`, `WEBP` or a file name such as `photo.jpg`) to get its types, the usual one first, or a type (`image/webp`) or part of one (`font/`, `+json`) to get its extensions; each result shows whether IANA registers the type, registered it and has since deprecated it (with the type to use instead) or not at all (common or vendor names such as `application/x-tar`), a one-line description for well-known types and its extensions, and copies the type or any extension with one tap; the most common web, image, font, audio and video, document and archive types are listed when the search is empty; can also pick a file from Files and show its type from its first bytes and from its name (only the first 512 bytes are read); about 2,750 types from the IANA Media Types registry and mime-db |
| SQL prettify | Development | Formats SQL as you type, for standard SQL, PostgreSQL, MySQL, MariaDB, SQLite, SQL Server (T-SQL), BigQuery and Oracle PL/SQL: each clause on its own line, indented by 2 or 4 spaces or a tab, with keywords and data types in upper case, lower case or as written; or minified to one line per statement, optionally without comments (optimizer hints are kept); several statements separated by `;` stay separate; only whitespace and keyword case change, so strings, quoted names, comments, PostgreSQL dollar-quoted bodies and parameters (`?`, `$1`, `:name`, `@name`, as the dialect uses them) are kept exactly, which the tool checks; SQL it cannot read gives a short message with the line and column instead of a partial result; the result is copied with one tap |
| Email normalizer | Development | Turns email addresses into a canonical form so that addresses reaching the same inbox compare equal, for de-duplicating sign-ups: reads one per line, comma- or semicolon-separated lists and `Name <address>` entries; always trims and lowercases the domain, and optionally lowercases the part before the @, removes `+tag` sub-addresses at Gmail, Outlook.com (Hotmail, Live, MSN), iCloud, Fastmail and Proton and `-keyword` at Yahoo (or `+tag` at every domain), removes dots at Gmail and dots, underscores and hyphens at Proton, writes googlemail.com as gmail.com and internationalized domains in Punycode; checks each address against a practical subset of RFC 5322 (dot-atom or quoted local parts, host-name domains, no comments or IP literals) with a reason for each one that fails, without checking that the mailbox exists; drops duplicates and copies the whole list with one tap |
| Text to Unicode | Converter | Shows text as Unicode as you type: each character (an emoji with its skin tone or a ZWJ sequence, or a letter with combining accents, counts as one) with each of its code points as `U+XXXX` and in decimal, its UTF-16 code units and UTF-8 bytes, and its general category and script (character names and blocks are left out, since they need large tables); the whole text as a `U+XXXX` list or as JavaScript `\uXXXX` (surrogate pairs) or `\u{X}`, CSS `\XXXX`, HTML `&#xXXXX;` or `&#NNNN;`, Python `\uXXXX`/`\UXXXXXXXX` or percent-encoded UTF-8 escapes, optionally escaping only non-ASCII characters, each with a copy button; also reads any of these forms back, mixed and with or without spaces, and says what is wrong and where for incomplete escapes, lone surrogates, values past U+10FFFF or bytes that are not UTF-8 |
| SVG placeholder generator | Images and videos | Builds a placeholder image as SVG as you type, for mock-ups and development: width and height in pixels (1 to 10,000, with presets such as 300×150, 640×480, 1280×720, 1920×1080 and a 512 square), background and text colors in any CSS notation the color converter reads (see-through colors kept as an opacity), the text (the size by default, escaped for XML), a font size that fits the text unless one is given, and optional rounded corners; shows a preview and gives the minimal SVG markup, a percent-encoded and a Base64 `data:image/svg+xml` URI and an HTML `<img>` element, each copied with one tap; the preview runs no scripts and loads nothing |
| Base64 file converter | Converter | Turns any file picked from Files (up to 10 MB) into Base64 and back, on the device: shows the file's name, size and type, found from its first bytes for common formats (PNG, JPEG, GIF, WebP, HEIC, AVIF, PDF, ZIP, EPUB, gzip, MP3, MP4 and others) or else from its extension, then the Base64, optionally URL-safe or broken into 76-character lines as in MIME, and a `data:` URI, each copied in full with one tap while long results show only their start; reads pasted Base64 or a data URI (whitespace ignored, either alphabet, padding optional), shows the decoded size and type, previews images, and saves or shares the file through the share sheet, with the position of the first invalid character when the input is not Base64; nothing is uploaded and the temporary copies are deleted |
| ETA calculator | Math | Estimates when a job will finish from how far it has got: the total and the amount done in items, percent or bytes (B, KB, MB, GB or TB, with 1 KB as 1000 or 1024 bytes, shown as KiB and so on for 1024), and either the time elapsed (`1:30`, `45 min`, `2h 5m`), the start time (`14:05`, taken as yesterday if that time has not come yet today, or `2024-03-10 14:05`, with a Now button) or a known rate per second, minute or hour; shows the average rate, the time remaining (`2 h 14 min`), the finish time in the device's time zone (with the day when it is not today, allowing for a clock change before then), the percentage done and a progress bar, updating every second; numbers take a point or a comma and stay exact at any size, and it says why there is no estimate yet, such as when nothing is done or no time has passed |
| Regex cheatsheet | Development | A searchable offline reference of JavaScript regular expression syntax: characters and escapes, character classes, Unicode property escapes, anchors and boundaries, greedy and lazy quantifiers, groups and backreferences, lookahead and lookbehind, alternation, flags (`d g i m s u y`), replacement patterns (`$1`, `$<name>`, `$&`, `$$` and the text before or after the match) and common patterns such as a whole word, an IPv4 address or an ISO date; each entry has a one-line explanation and, for most, a worked example; tap to copy, or open the example in the regex tester; the `v` flag, inline modifiers and duplicate group names are marked as not supported by the app's engine |
| Math evaluator | Math | Evaluates a mathematical expression as you type, with its own parser (no `eval`): `+ - * /`, `%` as remainder, `^` or `**` for powers (right-associative and tighter than a leading minus, so `-2^2` is -4), `!` factorial up to 170!, parentheses, numbers such as `1.5e-3` or `1_000`, the constants `pi`, `e` and `tau`, and `sqrt`, `cbrt`, `abs`, `round` (with optional places), `floor`, `ceil`, `min`, `max`, `exp`, `ln`, `log`, `log2`, `sin`, `cos`, `tan`, `asin`, `acos` and `atan` in radians or degrees; decimals stay exact through `+ - * / %` (so `0.1 + 0.2` is 0.3) and other results are shown to 15 significant digits and copied in full; names can be given values (`x = 3`) for the lines after; errors and unfinished input show their column; a short history, kept until you leave, can be tapped to reuse |
| Safelink decoder | Web | Shows where a link rewritten by an email security service really goes, without opening it: unwraps Microsoft Defender for Office 365 Safe Links (regional `*.safelinks.protection.outlook.com` hosts and `*.safelinks.protection.office365.us`), Proofpoint URL Defense v1, v2 and v3, and Google `/url?q=` redirects, layer by layer when one wraps another; accepts links pasted with surrounding whitespace, angle brackets, line breaks or `&amp;`; shows the original link with a copy button and its parts (host, path, query parameters) from the URL parser, plus each layer's other values such as Safe Links' `data`, `sdata` and `reserved` with a short explanation; says what is missing from a malformed link, and that decoding does not check whether the destination is safe |
| Text to binary | Converter | Writes text as its UTF-8 bytes in binary as you type (`Hi` becomes `01001000 01101001`), with bytes separated by spaces, not at all, or one character per line so that characters taking 2 to 4 bytes stand out, and optionally the same bytes in hexadecimal and octal; also reads bits back to text, with any whitespace or none between them, and says where the input goes wrong: a character other than 0 or 1, a bit count that is not a whole number of bytes, or the byte at which the bits stop being valid UTF-8 |
| Lorem ipsum generator | Text | Generates placeholder text from the Latin of Cicero's *De finibus bonorum et malorum* (the source of the classic passage): a chosen number of paragraphs, sentences or words, with sentence and paragraph lengths that vary, occasional commas, and an option to start with "Lorem ipsum dolor sit amet, consectetur adipiscing elit."; output as plain text or as HTML `<p>` paragraphs, with the word and character counts and a copy button |
| Git cheatsheet | Development | A searchable offline reference of everyday Git commands (checked against Git 2.56): setup and config, starting a repository, staging and committing, branches, merging and rebasing, remotes, history and diffs, undoing things, stashing, tags and how-do-I recipes such as amending or undoing the last commit; each with a one-line explanation, a warning where it rewrites history or discards work, and the older `checkout` and `reset` forms named; placeholders such as `<branch>` are highlighted, and tapping a command copies it |
| TOML to YAML | Converter | Converts a TOML 1.0 document to YAML 1.2 as you type, with tables as mappings and arrays of tables as lists of mappings, key order and every digit of 64-bit integers kept, whole floats kept as `1.0`, `inf` and `nan` as `.inf` and `.nan`, offset date-times and local dates as `!!timestamp` values with their text as written, and local date-times and local times as strings with a note; 2- or 4-space indent, short lists and mappings on one line, and quoting for YAML 1.1 readers; TOML errors show their line and column |
| User agent parser | Web | Reads a User-Agent string: browser and version, rendering engine (WebKit, Blink, Gecko and older ones) and version, operating system and version (Windows NT versions named, iOS and iPadOS told apart), device type (desktop, phone, tablet, TV, game console, bot or script), vendor and model where stated, and CPU architecture, each with a copy button; recognises in-app browsers of popular apps, common crawlers and HTTP clients, and notes frozen or reduced parts such as "Windows NT 10.0", macOS 10.15.7, "Android 10; K" and the iPad's Mac string; offers sample strings and the app's own web view string |
| Text to NATO alphabet | Converter | Spells text with the ICAO/NATO spelling alphabet as you type (`Hi 2` becomes `Hotel India (space) Two`), one character per line or separated by spaces or dashes, optionally marking uppercase and lowercase letters and using Niner and Tree, Fower, Fife for digits; spaces and punctuation are named, accented letters spelled by their base letter with the letter as typed, and anything else shown in brackets; also reads NATO words back to text, accepting Alpha, Juliet and Xray |
| YAML to TOML | Converter | Converts a YAML document whose top is a mapping to TOML 1.0 as you type, read as YAML 1.2 or 1.1, with aliases and merge keys expanded, mappings as `[tables]` (or short ones as inline tables), lists of mappings as `[[arrays of tables]]`, strings with line breaks as multi-line strings, key order and every digit of 64-bit integers kept, integers and floats kept apart, `.inf` and `.nan` as `inf` and `nan`, and timestamps as TOML dates and date-times with their offset as written; keys that are null are left out with a note and null in a list is refused, integers beyond 64 bits become strings with a note, keys that are not text become strings, several documents are refused, and YAML errors and warnings show their line and column |
| TOML to JSON | Converter | Converts a TOML 1.0 document to JSON as you type, with 2 spaces, 4 spaces, a tab or minified, tables as objects and arrays of tables as arrays of objects, keys in the order of the text (keys that look like numbers included), every digit of 64-bit integers kept and `1.0` kept a float; dates and times become strings as written and `inf`, `-inf` and `nan` the strings `"inf"`, `"-inf"` and `"nan"`, each with a note, and parse errors show their line and column |
| JSON to TOML | Converter | Converts a JSON object to TOML 1.0 as you type, with nested objects as `[tables]` (or short ones as inline tables), arrays of objects as `[[arrays of tables]]`, keys quoted only when needed, strings with line breaks as multi-line strings, key order and every digit of 64-bit integers kept and `1.0` kept a float; members that are null are left out with a note (TOML has no null) and null in an array is refused, integers beyond 64 bits become strings with a note, and strings that look like dates stay strings |
| List converter | Converter | Reshapes a list as you type: splits on new lines, commas, semicolons, tabs, whitespace or your own separator, trims, changes case, removes empty items and duplicates (keeping the first), sorts A to Z, Z to A, in natural order (`item2` before `item10`) or by length, and reverses; joins the items with your own separator, prefix, suffix and wrapping, or writes them as a JSON array, an SQL `IN` list with single quotes doubled, a Markdown bullet list or a CSV row; shows the item count before and after |
| XML to JSON | Converter | Converts XML to JSON as you type, with elements as keys, repeated elements as arrays (or every child as an array), attributes as `@` keys and text and CDATA as `#text`, 2 spaces, 4 spaces, a tab or minified, values kept as strings unless numbers and booleans are detected (every digit of large numbers kept), names kept with their namespace prefixes and comments left out; shows well-formedness errors with their line and column and warns about undeclared prefixes, using the same documented mapping as JSON to XML |
| JSON to YAML | Converter | Converts JSON to YAML 1.2 as you type, keeping key order and every digit of numbers, with 2 or 4 spaces, short lists and mappings optionally on one line, and strings that YAML 1.1 readers would misread, such as `yes`, `on` and `012`, quoted unless you turn it off |
| YAML to JSON | Converter | Converts YAML 1.2 (or 1.1, for yes/no booleans, older octal and timestamps) to JSON as you type, with 2 spaces, 4 spaces, a tab or minified, expanding anchors, aliases and merge keys and keeping every digit of large integers; several documents become an array, keys that are not strings become strings, timestamps ISO 8601 strings, binary Base64, and `.inf` and `.nan` the strings `".inf"` and `".nan"`; shows errors with their line and column, warns about repeated keys and refuses circular aliases and ones that would expand into a huge document |
| JSON to XML | Converter | Converts JSON to XML as you type, with keys as elements, arrays as repeated elements, `@` keys as attributes and `#text` as text, a root element named from a single top-level key or chosen by you, 2 spaces, 4 spaces, a tab or minified, an optional XML declaration, every digit of large numbers kept, and keys that are not XML names written with `_` in place of other characters; the same documented mapping reads XML back as JSON |
| Markdown to HTML | Converter | Converts CommonMark to HTML as you type, with GitHub's tables, strikethrough, task lists and autolinks as options, raw HTML escaped unless allowed, an optional full HTML document to copy, and a preview that runs no scripts and loads nothing from the internet |
| YAML viewer | Development | Checks YAML 1.2 (or 1.1, for yes/no booleans and older octal) as you type, with every document in a stream, anchors, aliases and merge keys, and reprints it with a 2- or 4-space indent, keeping comments and numbers as written (large integers keep every digit), optionally with flow style expanded; shows errors with their line and column, warns about repeated keys and aliases that would expand into a huge document, and lets you explore its structure level by level |
| XML formatter | Development | Checks XML for well-formedness as you type, with the line and column of each error and warnings for undeclared namespace prefixes, and pretty-prints it with 2 spaces, 4 spaces or a tab or minifies it, keeping the declaration, DOCTYPE, comments, CDATA sections and processing instructions as written, never changing text in mixed content or under `xml:space="preserve"`, optionally collapsing empty elements, never fetching external entities and stopping entity expansion before it can grow out of hand |
| PDF signature checker | Crypto | Picks a PDF from Files and checks each digital signature in it on the device: whether the signed bytes still match (SHA-1 to SHA-512), whether the signature value is valid for the signer's certificate (RSA PKCS #1 v1.5 and PSS, ECDSA P-256, P-384 and P-521), and whether changes were added after signing; shows the signer, claimed time, reason, location and the certificates included. It does not check trust or revocation. Files up to 20 MB |
| JSON diff | Web | Compares two JSON documents as data, at any depth and whatever their key order or number format, matching array items by position or by content, and copies the differences as a JSON Patch (RFC 6902) or as text |
| JSON to CSV | Development | Converts a JSON array of objects, a single object or an array of arrays to RFC 4180 CSV as you type, with nested objects flattened to dotted column names or kept as JSON text, a comma, semicolon or tab delimiter, CRLF or LF line endings, every digit of large numbers kept, a preview table and a warning (and optional escape) for values spreadsheets would read as formulas; also reads CSV back into a JSON array of objects |
| BIP39 generator | Crypto | Generates BIP39 recovery phrases of 12 to 24 words from a secure random source, on the device, converts entropy in hex to a phrase and back, checks a typed phrase (unknown words with the closest list entry, word count and checksum) and derives the 512-bit seed with an optional passphrase, using the bundled English word list |
| RSA key pair generator | Crypto | Generates a 2048-, 3072- or 4096-bit RSA key pair on the device from its secure random source (e = 65537, Miller-Rabin primes), as a PKCS #8 private key and SubjectPublicKeyInfo public key in PEM, an OpenSSH public key line with an editable comment, and its SHA-256 fingerprint as `ssh-keygen -l` prints it; the key is never stored |
| Text encryption | Crypto | Encrypts text with a passphrase and decrypts it again, on the device: AES-256-GCM with a key from PBKDF2-HMAC-SHA-256 and a random salt and nonce, in one self-describing Base64 string that detects a wrong passphrase or any change, and optionally the unauthenticated format of `openssl enc -aes-256-cbc -pbkdf2` |
| Bcrypt | Crypto | Hashes a password with bcrypt on the device, at a cost factor from 4 to 16 with a random 16-byte salt from a secure source, timing each hash, and checks a password against a $2a$, $2b$ or $2y$ hash, warning when the password is longer than the 72 bytes bcrypt reads |
| Password strength analyser | Crypto | Estimates how many guesses a password would take, on the device, from its length, character classes and common patterns: a bundled list of the 3,000 most common passwords (also with look-alike symbols or backwards), repeats, sequences, keyboard rows, years and dates, with the time to crack at three attack speeds and the weaknesses found |
| Random port generator | Development | Picks up to 20 different random TCP or UDP ports from a secure random source, in the user ports, the dynamic ports or a custom range, skipping ports that popular services and development tools use by default |
| MAC address lookup | Network | Finds the organization a MAC address or its first octets were assigned to, offline, in the IEEE's MA-L (OUI), MA-M and MA-S registries, matching the longest prefix, explains the first octet's unicast/multicast and global/local bits, and writes the address with colons, hyphens, Cisco dots or plain hex |
| MAC address generator | Network | Generates up to 100 random MAC addresses from a secure random source, locally administered unicast by default or keeping a prefix such as an OUI, with a choice of separator, Cisco dots included, and letter case |
| IPv4 address converter | Network | Converts an IPv4 address between dotted decimal, a decimal number, hexadecimal, dotted hex, binary and its IPv4-mapped IPv6 forms, detecting the form typed, and shows what kind of address it is from the IANA special-purpose registry |
| IPv6 ULA generator | Network | Generates a random unique local IPv6 /48 prefix (RFC 4193) from a secure random source or the RFC's SHA-1 method, with its first and last /64 subnets, and checks an existing prefix or address, showing its Global ID and subnet ID |
| IPv4 range expander | Network | Lists the fewest CIDR blocks that cover exactly a range of IPv4 addresses, given in either order, with the number of addresses and the smallest single block that contains the range |
| Basic auth generator | Web | Builds the Authorization header for HTTP Basic authentication from a username and password, encoded as UTF-8, with a curl example, and reads the username and password back from a header |
| OTP code generator | Web | Generates and checks TOTP and HOTP one-time passwords from a Base32 secret, as authenticator apps do, with SHA-1, SHA-256 or SHA-512, 6 or 8 digits and a countdown, and reads and writes otpauth:// links, with a QR code to scan |
| Slugify | Web | Turns text into a URL-safe slug, with accents removed, a choice of separator and case, other scripts kept or dropped, and an optional maximum length that keeps whole words |
| Wi-Fi QR code generator | Images and videos | Makes a QR code that joins a Wi-Fi network, for WPA, WEP or open networks, hidden or not, and copies it as an image or text |
| HTML entities | Web | Escapes text for HTML, only the characters that must be escaped or every character outside ASCII as named, decimal or hexadecimal references, and decodes every named and numeric character reference in the HTML Standard |
| Crontab generator | Development | Describes a cron schedule in plain English and lists its next runs in the device's time zone, as Vixie cron and cronie read it, with presets and a builder |
| Chmod calculator | Development | Works out Unix file permissions from read, write, execute and special-bit toggles, or from an octal or ls -l mode, and shows the octal and symbolic forms, the chmod commands and what the mode allows |
| HTTP status codes | Web | Lists every HTTP response status code in the IANA registry, plus a few common unofficial ones, with what each means and where it is defined, searchable by number or words |
| Color converter | Converter | Converts a color between hex, RGB, HSL, HWB, OKLCH, OKLab, CMYK and CSS color names, detecting the notation typed, with a swatch, sliders and its WCAG contrast on white and black |
| URL parser | Web | Splits a URL into its scheme, credentials, host, port, path, query parameters and fragment, as browsers read it |
| Text diff | Text | Compares two texts line by line, highlights the words or characters that changed in a unified or side-by-side view, and copies the result as a unified diff |
| Case converter | Converter | Writes text in camelCase, PascalCase, snake_case, kebab-case, Title Case and other letter cases at once, splitting words at spaces, punctuation and changes of case |
| Regex tester | Development | Shows what a JavaScript regular expression matches in a text, with each match's position and capture groups, and the text with the matches replaced |
| Date-time converter | Converter | Converts a date and time between ISO 8601, Unix time, RFC 2822 / HTTP dates, readable local and UTC dates and Excel serial dates, detecting the format typed, and shows how long ago it was, its weekday, ISO week and day of the year |
| JWT parser | Web | Decodes the header and claims of a JSON Web Token, shows its times as dates and whether it has expired, and does not verify the signature |
| IBAN validator | Data | Checks the country, length, structure and check digits of an IBAN, and shows its bank, branch and account parts |
| Temperature converter | Measurement | Converts a temperature between Celsius, Fahrenheit, Kelvin, Rankine and four historical scales |
| QR code generator | Images and videos | Makes a QR code for text or a URL, with a choice of error correction level, and copies it as an image |
| JSON formatter | Development | Pretty-prints or minifies JSON, with sorted keys if wanted, and shows where invalid JSON goes wrong |
| Percentage calculator | Math | Works out a percentage of a number, one number as a percentage of another, and the percentage change between two numbers |
| Text statistics | Text | Counts the characters, words, sentences, lines, paragraphs and UTF-8 bytes of text |
| URL encoder | Web | Percent-encodes text for use in a URL, as one component or as a whole URL, and decodes it back |
| Roman numeral converter | Converter | Converts whole numbers from 1 to 3,999 to Roman numerals and back, and shows the numeral one decimal place at a time |
| Integer base converter | Converter | Converts whole numbers of any size between binary, octal, decimal, hexadecimal and any other base from 2 to 36 |
| HMAC generator | Crypto | Shows the HMAC of a message under a secret key, with MD5 or a SHA hash function, in hex or Base64 |
| ULID generator | Crypto | Generates ULIDs: sortable identifiers made of a timestamp and random characters |
| Token generator | Crypto | Generates random strings of a chosen length from uppercase and lowercase letters, digits and symbols |
| Base64 text | Converter | Encodes text as standard or URL-safe Base64 and decodes it back |
| Hash text | Crypto | Shows the MD5, SHA-1, SHA-256, SHA-384 and SHA-512 digests of text, in hex or Base64 |
| UUID generator | Crypto | Generates version 4 (random) and version 7 (time-ordered) UUIDs |
| IPv4 subnet calculator | Network | Shows the network, netmask, host range and size of a CIDR block |

## Development

The app is built with [Expo](https://expo.dev) and TypeScript, and targets iOS only.

You need Node.js 22.13 or later and, to run it in the simulator, Xcode.

```bash
npm install
```

```bash
npm run ios
```

`npm run ios` starts the development server and opens the app in the iOS simulator. To use a phone instead, run `npm start` and scan the QR code with the camera; the app opens in [Expo Go](https://expo.dev/go).

| Command | What it does |
| --- | --- |
| `npm start` | Starts the development server |
| `npm run ios` | Starts the server and opens the iOS simulator |
| `npm test` | Runs the unit tests |
| `npm run typecheck` | Checks types |
| `npm run lint` | Runs ESLint |

Pull requests run the typecheck, lint and tests in GitHub Actions.

## Project layout

```
src/
  app/          Screens and navigation (Expo Router, file-based)
  components/   Shared UI: sections, rows, controls
  crypto/       Shared hashing, HMAC and secure randomness
  csv/          Shared RFC 4180 CSV writer and reader
  date/         Shared calendar arithmetic and time zones
  decimal/      Shared exact decimal numbers
  diff/         Shared Myers diff of two sequences, used by the text diff and JSON diff
  encoding/     Shared byte encodings: Base64, Base32, UTF-8, percent-encoding
  favorites/    Favorite tools, saved on the device
  json/         Shared JSON parser and printer that keep numbers as written
  math/         Shared expression parser and evaluator, with exact decimal arithmetic where it can
  network/      Shared IPv4 and IPv6 address parsing and formatting, CIDR block arithmetic and MAC addresses
  qr/           Shared QR code encoder and PNG writer
  text/         Shared text pieces: word splitting, visible characters (grapheme clusters) and what each one is
  theme/        Light and dark color roles, and the colors of added and removed lines
  toml/         Shared TOML 1.0 printer and mapping to and from JSON, reading TOML with the smol-toml package
  tools/        One folder per tool, plus the registry
  xml/          Shared XML parser that checks well-formedness and keeps text as written, its printer, and the JSON mapping
  yaml/         Shared YAML parsing, printing and alias limits, wrapping the yaml package, and the mapping to JSON
```

Light and dark appearance follow the system setting. Colors are defined once, as named roles, in `src/theme/colors.ts`.

## Adding a tool

Each tool lives in its own folder under `src/tools/`:

```
src/tools/my-tool/
  index.ts        The tool's definition: id, name, category, icon, screen
  my-tool.ts      The logic, as plain functions with no UI
  my-tool.test.ts Tests for the logic
  screen.tsx      The screen, built from the shared components
```

Then add the tool to the list in `src/tools/registry.ts`. It appears in its category, in search and can be made a favorite with no further wiring.

A tool's `id` is used in routes and in saved favorites, so it should not change once released.

## Credits

The idea and the catalogue of tools are inspired by [IT Tools](https://github.com/CorentinTh/it-tools) by Corentin Thomasset, a web app released under the GPL-3.0 license. This project is an independent implementation and contains none of its code.

The password strength analyser bundles the 3,000 most common passwords from the `xato-net-10-million-passwords-10000.txt` list of [SecLists](https://github.com/danielmiessler/SecLists) by Daniel Miessler, released under the MIT license.

The MIME types tool bundles the media types of the [IANA Media Types registry](https://www.iana.org/assignments/media-types/), which IANA dedicates to the public domain under CC0 1.0, and the file name extensions and common unregistered types of [mime-db](https://github.com/jshttp/mime-db) by Jonathan Ong, Douglas Christopher Wilson and contributors, released under the MIT license; `node scripts/generate-media-types.mjs` builds the table from both.

The ASCII art text tool bundles ten fonts distributed with [FIGlet](https://github.com/cmatsuoka/figlet) 2.2.5 (Standard, Big, Slant, Small, Small Slant, Shadow, Block, Lean, Script and Mini) by Glenn Chappell and Ian Chai, with changes by John Cowan and Paul Burton, released under the New BSD (3-clause) license; `node scripts/generate-figlet-fonts.mjs` cuts them down to printable ASCII and the German letters and notes that in each font, as the fonts' terms ask. Its tests compare the output with FIGlet's own regression test results.

The bcrypt tool uses [bcrypt.js](https://github.com/dcodeIO/bcrypt.js) by Daniel Wirtz and contributors, released under the BSD-3-Clause license.

The BIP39 generator bundles the English word list of [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) from the [Bitcoin Improvement Proposals](https://github.com/bitcoin/bips) repository, released under the MIT license, and uses @noble/hashes for its checksum and seed.

The Markdown to HTML tool uses [markdown-it](https://github.com/markdown-it/markdown-it) by Vitaly Puzrin, Alex Kocharin and contributors, released under the MIT license, and shows its preview in [react-native-webview](https://github.com/react-native-webview/react-native-webview), released under the MIT license.

The PDF signature checker uses [@noble/curves](https://github.com/paulmillr/noble-curves) by Paul Miller for ECDSA, audited pure-JavaScript cryptography released under the MIT license.

The text encryption tool uses [@noble/ciphers](https://github.com/paulmillr/noble-ciphers) and [@noble/hashes](https://github.com/paulmillr/noble-hashes) by Paul Miller, audited pure-JavaScript cryptography released under the MIT license.

The SQL prettify tool uses [sql-formatter](https://github.com/sql-formatter-org/sql-formatter) by ZeroTurnaround, George Leslie-Waksman, inferrinizzard and other contributors, released under the MIT license, which parses with [nearley](https://github.com/kach/nearley) by Kartik Chandra, Tim Radvan and contributors, released under the MIT license.

The device information tool reads the device with [expo-device](https://github.com/expo/expo/tree/main/packages/expo-device), the language and region settings with [expo-localization](https://github.com/expo/expo/tree/main/packages/expo-localization), the app's native version and build with [expo-application](https://github.com/expo/expo/tree/main/packages/expo-application) and the battery with [expo-battery](https://github.com/expo/expo/tree/main/packages/expo-battery), by 650 Industries (Expo), released under the MIT license.

The YAML viewer and the YAML to JSON tool use [yaml](https://github.com/eemeli/yaml) by Eemeli Aro, a YAML 1.1 and 1.2 parser and printer released under the ISC license.

The shared TOML code reads TOML with [smol-toml](https://github.com/squirrelchat/smol-toml) by Squirrel Chat and contributors, a TOML 1.0 parser and printer released under the BSD-3-Clause license; the JSON to TOML tool writes TOML with its own printer, and its tests read the result back with smol-toml.

The app lists every third-party package and data set it ships, with its licence text, under Settings → Acknowledgements. That list is generated by `node scripts/generate-acknowledgements.mjs` from the licence files in `node_modules` and the hand-kept entries in `scripts/licences/`; run it again after adding or upgrading a dependency or regenerating a data set. A test fails while a runtime dependency is missing from it.

## License

[MIT](LICENSE)
