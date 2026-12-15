/**
 * JavaScript regular expression syntax, grouped by topic.
 *
 * Checked against MDN's regular expressions guide and reference (December 2026). Entries the app's
 * own engine (Hermes) refuses carry a warning, so the list matches what the regex tester accepts.
 * Patterns are written with String.raw, so a backslash in the source is a backslash in the pattern.
 */

import type { CheatsheetEntry, CheatsheetSection } from '@/cheatsheet/cheatsheet';

/** A small worked example: the pattern run on some text, and what it finds or turns the text into. */
export type RegexExample = {
  /** The pattern to run. Defaults to the entry's command. */
  pattern?: string;
  /** Flags such as `gi`. When left out, the regex tester keeps its own defaults (global on). */
  flags?: string;
  text: string;
  /** What the first match is. */
  match?: string;
  /** Texts the pattern must not match at all. */
  rejects?: readonly string[];
  /** A replacement string, and what the text becomes with it. */
  replacement?: string;
  result?: string;
  /** Wording shown instead of the one made from the fields above, for text with line breaks. */
  shown?: string;
};

export type RegexEntry = CheatsheetEntry & { tryIt?: RegexExample };

const UNSUPPORTED = "Not supported by this app's engine: the regex tester refuses it.";

const sections: readonly CheatsheetSection<RegexEntry>[] = [
  {
    title: 'Characters and escapes',
    entries: [
      {
        command: '.',
        description: 'Any one character except a line break (`\\n`, `\\r`, U+2028, U+2029). With the `s` flag it matches line breaks too.',
        keywords: ['dot', 'any', 'wildcard'],
        tryIt: { pattern: 'c.t', text: 'cut cat', match: 'cut' },
      },
      {
        command: String.raw`\.`,
        description:
          'A backslash makes a special character literal. These need it: `^ $ \\ . * + ? ( ) [ ] { } |`, and `/` inside a `/…/` literal.',
        keywords: ['escape', 'literal', 'special', 'backslash'],
        tryIt: { pattern: String.raw`3\.14`, text: 'pi is 3.14', match: '3.14' },
      },
      {
        command: String.raw`\\`,
        description: 'A literal backslash.',
        keywords: ['escape', 'backslash'],
        tryIt: { pattern: String.raw`\\\w+`, text: String.raw`C:\temp`, match: String.raw`\temp` },
      },
      {
        command: String.raw`\n`,
        description: 'Line feed, the usual line break. `\\r` is a carriage return; Windows ends lines with `\\r\\n`.',
        keywords: ['newline', 'line break', 'lf', 'cr', 'crlf', 'carriage return'],
      },
      {
        command: String.raw`\t`,
        description: 'Tab. `\\v` is a vertical tab and `\\f` a form feed.',
        keywords: ['tab', 'whitespace'],
      },
      {
        command: String.raw`\0`,
        description: 'The NUL character (code 0). It must not be followed by another digit.',
        keywords: ['null', 'nul', 'zero'],
      },
      {
        command: String.raw`\x41`,
        description: 'The character with this two-digit hexadecimal code, here `A`.',
        keywords: ['hex', 'hexadecimal', 'code'],
        tryIt: { pattern: String.raw`\x41+`, text: 'bAAd', match: 'AA' },
      },
      {
        command: String.raw`\u00e9`,
        description: 'The character with this four-digit hexadecimal code, here `\u00e9`.',
        keywords: ['unicode', 'code point', 'hex', 'accent'],
        tryIt: { text: 'caf\u00e9', match: '\u00e9' },
      },
      {
        command: String.raw`\u{1F600}`,
        description: 'Any code point by its hexadecimal value, including emoji. Needs the `u` flag.',
        keywords: ['unicode', 'code point', 'emoji', 'astral'],
        tryIt: { flags: 'gu', text: 'hi \u{1F600}', match: '\u{1F600}' },
      },
      {
        command: String.raw`\cJ`,
        description: 'A control character by its letter: `\\cJ` is a line feed, `\\cM` a carriage return.',
        keywords: ['control', 'ctrl'],
      },
    ],
  },
  {
    title: 'Character classes',
    entries: [
      {
        command: String.raw`\d`,
        description: 'A digit, 0 to 9. Only ASCII digits: use `\\p{Nd}` with the `u` flag for digits of other scripts.',
        keywords: ['digit', 'number', 'numeric'],
        tryIt: { pattern: String.raw`\d+`, text: 'Room 42', match: '42' },
      },
      {
        command: String.raw`\D`,
        description: 'Any character that is not a digit.',
        keywords: ['non-digit', 'not digit'],
        tryIt: { pattern: String.raw`\D+`, text: '42abc7', match: 'abc' },
      },
      {
        command: String.raw`\w`,
        description: 'A word character: an ASCII letter, a digit or `_`. Accented letters do not count.',
        keywords: ['word', 'alphanumeric', 'letter'],
        tryIt: { pattern: String.raw`\w+`, text: 'hello, world', match: 'hello' },
      },
      {
        command: String.raw`\W`,
        description: 'Any character that is not a word character.',
        keywords: ['non-word', 'not word', 'punctuation'],
        tryIt: { pattern: String.raw`\W+`, text: 'a+b=c', match: '+' },
      },
      {
        command: String.raw`\s`,
        description: 'Whitespace: space, tab, line breaks, no-break space and the other Unicode spaces.',
        keywords: ['whitespace', 'space', 'blank'],
        tryIt: { pattern: String.raw`a\sb`, text: 'a b c', match: 'a b' },
      },
      {
        command: String.raw`\S`,
        description: 'Any character that is not whitespace.',
        keywords: ['non-whitespace', 'not space'],
        tryIt: { pattern: String.raw`\S+`, text: '  word  ', match: 'word' },
      },
      {
        command: '[abc]',
        description: 'Any one of the characters listed.',
        keywords: ['set', 'bracket', 'any of'],
        tryIt: { pattern: 'gr[ae]y', text: 'grey', match: 'grey' },
      },
      {
        command: '[^abc]',
        description: 'Any one character not listed, line breaks included.',
        keywords: ['negated', 'negation', 'not', 'except', 'caret'],
        tryIt: { pattern: '[^aeiou ]+', text: 'a strength', match: 'str' },
      },
      {
        command: '[a-z]',
        description: 'Any character in a range. Ranges and single characters can be mixed, as in `[a-fA-F0-9_]`.',
        keywords: ['range', 'set', 'hex'],
        tryIt: { pattern: '#[a-f0-9]+', text: 'color #3fa9c0', match: '#3fa9c0' },
      },
      {
        command: '[.?!-]',
        description:
          'Inside brackets most special characters are literal. Escape `]` and `\\`; put `^` anywhere but first, and `-` first or last.',
        keywords: ['literal', 'escape', 'punctuation'],
        tryIt: { text: 'Hi!', match: '!' },
      },
      {
        command: String.raw`[\b]`,
        description: 'Inside brackets, `\\b` is the backspace character, not a word boundary.',
        keywords: ['backspace'],
      },
    ],
  },
  {
    title: 'Unicode property escapes',
    entries: [
      {
        command: String.raw`\p{L}`,
        description: 'A letter in any script. Every `\\p{…}` needs the `u` flag; without it, `\\p` is just the letter p.',
        keywords: ['letter', 'unicode', 'property', 'accent', 'international'],
        tryIt: { pattern: String.raw`\p{L}+`, flags: 'gu', text: 'caf\u00e9 noir', match: 'caf\u00e9' },
      },
      {
        command: String.raw`\P{L}`,
        description: 'A capital `P` negates: any character that is not a letter.',
        keywords: ['negated', 'not', 'unicode', 'property'],
        tryIt: { pattern: String.raw`\P{L}+`, flags: 'gu', text: 'abc123def', match: '123' },
      },
      {
        command: String.raw`\p{Lu}`,
        description: 'An uppercase letter. `\\p{Ll}` is a lowercase one.',
        keywords: ['uppercase', 'capital', 'lowercase', 'unicode', 'property'],
        tryIt: { flags: 'gu', text: 'iPhone', match: 'P' },
      },
      {
        command: String.raw`\p{Nd}`,
        description: 'A decimal digit in any script. `\\p{N}` takes any number, such as fractions and Roman numerals.',
        keywords: ['digit', 'number', 'unicode', 'property'],
        tryIt: { pattern: String.raw`\p{Nd}+`, flags: 'gu', text: 'id \u0664\u0662', match: '\u0664\u0662' },
      },
      {
        command: String.raw`\p{Script=Greek}`,
        description: 'A character of one script. `sc=` is the short form; `Script_Extensions=` (`scx=`) also counts characters shared between scripts.',
        keywords: ['script', 'alphabet', 'greek', 'cyrillic', 'latin', 'unicode', 'property'],
        tryIt: { pattern: String.raw`\p{Script=Greek}+`, flags: 'gu', text: 'alpha \u03b1\u03b2\u03b3', match: '\u03b1\u03b2\u03b3' },
      },
      {
        command: String.raw`\p{Emoji_Presentation}`,
        description: 'A character shown as an emoji by default. `\\p{Emoji}` also takes digits and `#`, which can become emoji.',
        keywords: ['emoji', 'unicode', 'property'],
        tryIt: { flags: 'gu', text: 'ok \u{1F44D}', match: '\u{1F44D}' },
      },
    ],
  },
  {
    title: 'Anchors and boundaries',
    entries: [
      {
        command: '^',
        description: 'The start of the text. With the `m` flag, also the start of each line.',
        keywords: ['start', 'begin', 'caret', 'anchor', 'line'],
        tryIt: { pattern: String.raw`^\w+`, text: 'first second', match: 'first' },
      },
      {
        command: '$',
        description: 'The end of the text. With the `m` flag, also the end of each line.',
        keywords: ['end', 'dollar', 'anchor', 'line'],
        tryIt: { pattern: String.raw`\w+$`, text: 'first last', match: 'last' },
      },
      {
        command: String.raw`\b`,
        description: 'A word boundary: between a word character and something that is not one, or the edge of the text.',
        keywords: ['word boundary', 'whole word', 'anchor'],
        tryIt: { pattern: String.raw`\bcat\b`, text: 'concat cat', match: 'cat' },
      },
      {
        command: String.raw`\B`,
        description: 'Not a word boundary: both sides are word characters, or neither is.',
        keywords: ['non-boundary', 'inside word', 'anchor'],
        tryIt: { pattern: String.raw`\Bcat`, text: 'concat', match: 'cat' },
      },
    ],
  },
  {
    title: 'Quantifiers',
    entries: [
      {
        command: '*',
        description: 'Zero or more of what comes before, as many as possible.',
        keywords: ['star', 'repeat', 'greedy', 'zero or more'],
        tryIt: { pattern: 'ab*', text: 'abbbc', match: 'abbb' },
      },
      {
        command: '+',
        description: 'One or more, as many as possible.',
        keywords: ['plus', 'repeat', 'greedy', 'one or more'],
        tryIt: { pattern: String.raw`\d+`, text: 'abc 2026', match: '2026' },
      },
      {
        command: '?',
        description: 'Zero or one: makes what comes before optional.',
        keywords: ['optional', 'question mark', 'zero or one'],
        tryIt: { pattern: 'colou?r', text: 'color', match: 'color' },
      },
      {
        command: '{3}',
        description: 'Exactly this many times.',
        keywords: ['exactly', 'repeat', 'count', 'braces'],
        tryIt: { pattern: String.raw`\d{4}`, text: 'in 2026', match: '2026' },
      },
      {
        command: '{2,}',
        description: 'At least this many times, as many as possible.',
        keywords: ['at least', 'repeat', 'minimum', 'braces'],
        tryIt: { pattern: 'a{2,}', text: 'a aa aaa', match: 'aa' },
      },
      {
        command: '{2,4}',
        description: 'Between two counts, inclusive, as many as possible.',
        keywords: ['between', 'range', 'repeat', 'braces'],
        tryIt: { pattern: String.raw`\d{2,4}`, text: '1234567', match: '1234' },
      },
      {
        command: '.+',
        description: 'Greedy: takes as much as it can, then gives back only what the rest of the pattern needs.',
        keywords: ['greedy', 'longest'],
        tryIt: { pattern: '<.+>', text: '<b>bold</b>', match: '<b>bold</b>' },
      },
      {
        command: '.+?',
        description: 'A `?` after any quantifier (`*?`, `+?`, `??`, `{2,4}?`) makes it lazy: as few as possible.',
        keywords: ['lazy', 'non-greedy', 'reluctant', 'shortest', 'minimal'],
        tryIt: { pattern: '<.+?>', text: '<b>bold</b>', match: '<b>' },
      },
    ],
  },
  {
    title: 'Groups and backreferences',
    entries: [
      {
        command: String.raw`(\d+)`,
        description: 'A capturing group: groups part of the pattern and remembers what it matched, numbered from 1 by its opening parenthesis.',
        keywords: ['capture', 'group', 'parentheses', 'submatch'],
        tryIt: { pattern: String.raw`(\d+)-(\d+)`, text: 'pages 10-20', match: '10-20' },
      },
      {
        command: '(?:ab)+',
        description: 'A non-capturing group: groups without remembering, for quantifiers and alternation.',
        keywords: ['non-capturing', 'group', 'passive'],
        tryIt: { text: 'ababx', match: 'abab' },
      },
      {
        command: String.raw`(?<year>\d{4})`,
        description: 'A named group, read back as `match.groups.year`. It is numbered too.',
        keywords: ['named', 'capture', 'group', 'name'],
        tryIt: { pattern: String.raw`(?<year>\d{4})-(?<month>\d\d)`, text: 'Due 2026-12', match: '2026-12' },
      },
      {
        command: String.raw`(\w)\1`,
        description: 'A backreference: `\\1` matches the same text group 1 matched, `\\2` group 2, and so on.',
        keywords: ['backreference', 'repeat', 'same', 'double'],
        tryIt: { text: 'look', match: 'oo' },
      },
      {
        command: String.raw`(?<q>['"]).*?\k<q>`,
        description: 'A named backreference: `\\k<name>` matches the same text the named group matched.',
        keywords: ['backreference', 'named', 'quote'],
        tryIt: { text: 'say "hi" now', match: '"hi"' },
      },
      {
        command: '(?<n>a)|(?<n>b)',
        description: 'The same group name in alternatives that can never both match.',
        warning: UNSUPPORTED,
        keywords: ['duplicate', 'named', 'group'],
      },
    ],
  },
  {
    title: 'Lookahead and lookbehind',
    entries: [
      {
        command: String.raw`\d+(?=%)`,
        description: 'Lookahead, `(?=…)`: what follows must match, without becoming part of the match.',
        keywords: ['lookahead', 'positive', 'followed by', 'lookaround', 'assertion'],
        tryIt: { text: 'up 50% of 80', match: '50' },
      },
      {
        command: String.raw`\d+(?![\d%])`,
        description: 'Negative lookahead, `(?!…)`: what follows must not match.',
        keywords: ['lookahead', 'negative', 'not followed by', 'lookaround', 'assertion'],
        tryIt: { text: 'up 50% of 80', match: '80' },
      },
      {
        command: String.raw`(?<=\$)\d+`,
        description: 'Lookbehind, `(?<=…)`: what comes before must match. It can be of any length.',
        keywords: ['lookbehind', 'positive', 'preceded by', 'lookaround', 'assertion'],
        tryIt: { text: 'costs $30', match: '30' },
      },
      {
        command: String.raw`(?<!\$)\b\d+`,
        description: 'Negative lookbehind, `(?<!…)`: what comes before must not match.',
        keywords: ['lookbehind', 'negative', 'not preceded by', 'lookaround', 'assertion'],
        tryIt: { text: 'costs $30 for 2', match: '2' },
      },
    ],
  },
  {
    title: 'Alternation',
    entries: [
      {
        command: 'cat|dog',
        description: 'Either side. `|` has the lowest priority, so `^a|b$` means `^a` or `b$`.',
        keywords: ['or', 'either', 'pipe', 'alternative'],
        tryIt: { text: 'hot dog', match: 'dog' },
      },
      {
        command: '(?:jpe?g|png)',
        description: 'A group keeps alternatives inside part of the pattern.',
        keywords: ['or', 'group', 'alternative', 'extension'],
        tryIt: { pattern: String.raw`\.(?:jpe?g|png)$`, text: 'photo.jpeg', match: '.jpeg' },
      },
      {
        command: 'Java|JavaScript',
        description: 'Alternatives are tried left to right and the first that fits wins, not the longest: put longer ones first.',
        keywords: ['or', 'order', 'priority', 'alternative'],
        tryIt: { text: 'JavaScript', match: 'Java' },
      },
    ],
  },
  {
    title: 'Flags',
    entries: [
      {
        command: 'g',
        description: 'Global: find every match, not only the first. Needed by `matchAll` and `replaceAll` with a regex.',
        keywords: ['global', 'all', 'flag'],
        tryIt: { pattern: String.raw`\d`, flags: 'g', text: 'a1b2c3', match: '1' },
      },
      {
        command: 'i',
        description: 'Ignore case: upper and lower case match each other.',
        keywords: ['ignore case', 'case-insensitive', 'flag'],
        tryIt: { pattern: 'hello', flags: 'gi', text: 'Hello', match: 'Hello' },
      },
      {
        command: 'm',
        description: 'Multiline: `^` and `$` also match at the start and end of each line.',
        keywords: ['multiline', 'lines', 'flag'],
        tryIt: { pattern: String.raw`^\w+$`, flags: 'gm', text: 'one\ntwo', match: 'one', shown: 'Finds `one` and `two` on separate lines' },
      },
      {
        command: 's',
        description: 'Dot-all: `.` matches line breaks too.',
        keywords: ['dotall', 'dot all', 'single line', 'newline', 'flag'],
        tryIt: { pattern: 'a.b', flags: 'gs', text: 'a\nb', match: 'a\nb', shown: 'Finds `a`, a line break and `b`' },
      },
      {
        command: 'u',
        description: 'Unicode: reads the pattern by code point, so an emoji counts as one character, and allows `\\u{…}` and `\\p{…}`. Its syntax is stricter.',
        keywords: ['unicode', 'code point', 'emoji', 'flag'],
        tryIt: { pattern: '^.$', flags: 'gu', text: '\u{1F600}', match: '\u{1F600}' },
      },
      {
        command: 'y',
        description: 'Sticky: a match must start exactly at `lastIndex`, where the previous one ended.',
        keywords: ['sticky', 'lastindex', 'tokenizer', 'flag'],
        tryIt: { pattern: String.raw`\d`, flags: 'gy', text: '12a3', match: '1' },
      },
      {
        command: 'd',
        description: 'Indices: each match also gives the start and end of every group, in `match.indices`. The regex tester always uses it.',
        keywords: ['indices', 'positions', 'hasindices', 'flag'],
      },
      {
        command: 'v',
        description: 'Unicode sets: an upgrade of `u` with set operations such as `[\\p{L}--[a-z]]` and string properties.',
        warning: UNSUPPORTED,
        keywords: ['unicodesets', 'unicode sets', 'flag'],
      },
      {
        command: '(?i:abc)',
        description: 'Modifiers, `(?i:…)` and `(?-i:…)`: turn `i`, `m` or `s` on (or off with `-`) for part of the pattern only.',
        warning: UNSUPPORTED,
        keywords: ['modifiers', 'inline flags', 'ignore case', 'flag'],
      },
    ],
  },
  {
    title: 'Replacement patterns',
    entries: [
      {
        command: '$1',
        description: 'Inserts what group 1 matched. A group that does not exist is inserted as written; one that did not take part, as nothing.',
        keywords: ['replace', 'group', 'backreference', 'substitution'],
        tryIt: { pattern: String.raw`(\w+) (\w+)`, text: 'Ada Lovelace', replacement: '$2, $1', result: 'Lovelace, Ada' },
      },
      {
        command: '$<name>',
        description: 'Inserts what a named group matched.',
        keywords: ['replace', 'named', 'group', 'substitution'],
        tryIt: {
          pattern: String.raw`(?<y>\d{4})-(?<m>\d\d)`,
          text: '2026-12',
          replacement: '$<m>/$<y>',
          result: '12/2026',
        },
      },
      {
        command: '$&',
        description: 'Inserts the whole match.',
        keywords: ['replace', 'match', 'whole', 'substitution'],
        tryIt: { pattern: String.raw`\d+`, text: 'Room 42', replacement: '[$&]', result: 'Room [42]' },
      },
      {
        command: '$`',
        description: 'Inserts the text before the match.',
        keywords: ['replace', 'before', 'prefix', 'backtick', 'substitution'],
        tryIt: { pattern: '-', text: 'ab-cd', replacement: '[$`]', result: 'ab[ab]cd' },
      },
      {
        command: "$'",
        description: 'Inserts the text after the match.',
        keywords: ['replace', 'after', 'suffix', 'quote', 'substitution'],
        tryIt: { pattern: '-', text: 'ab-cd', replacement: "[$']", result: 'ab[cd]cd' },
      },
      {
        command: '$$',
        description: 'Inserts a literal dollar sign.',
        keywords: ['replace', 'dollar', 'escape', 'substitution'],
        tryIt: { pattern: String.raw`\d+`, text: 'price 5', replacement: '$$$&', result: 'price $5' },
      },
    ],
  },
  {
    title: 'Common patterns',
    entries: [
      {
        command: String.raw`\bcat\b`,
        description: 'A whole word, not part of a longer one. Add the `i` flag to ignore case.',
        keywords: ['whole word', 'word', 'exact'],
        tryIt: { flags: 'gi', text: 'Concat the Cat', match: 'Cat' },
      },
      {
        command: String.raw`^\d+$`,
        description: 'Digits only, at least one, and nothing else.',
        keywords: ['digits only', 'numeric', 'integer', 'number', 'validate'],
        tryIt: { text: '12345', match: '12345', rejects: ['12a45', ''] },
      },
      {
        command: String.raw`^\S(?:.*\S)?$`,
        description: 'A line with no whitespace at either end. To trim instead, replace `^\\s+|\\s+$` (with `g`) with nothing.',
        keywords: ['trim', 'trimmed', 'whitespace', 'line', 'leading', 'trailing'],
        tryIt: { text: 'hello world', match: 'hello world', rejects: [' hello', 'hello '] },
      },
      {
        command: String.raw`^[^\s@]+@[^\s@]+\.[^\s@]+$`,
        description:
          'Looks roughly like an email address. Real validation is much harder: the only sure check is sending a message to it.',
        keywords: ['email', 'mail', 'address', 'validate'],
        tryIt: { text: 'ada@example.com', match: 'ada@example.com', rejects: ['ada@example', 'a b@c.d'] },
      },
      {
        command: String.raw`^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$`,
        description: 'One IPv4 octet: a number from 0 to 255, without leading zeros.',
        keywords: ['ipv4', 'ip', 'octet', 'byte', '255', 'network'],
        tryIt: { text: '255', match: '255', rejects: ['256', '01'] },
      },
      {
        command: String.raw`^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$`,
        description: 'A whole IPv4 address: four octets separated by dots.',
        keywords: ['ipv4', 'ip', 'address', 'network', 'validate'],
        tryIt: { text: '203.0.113.7', match: '203.0.113.7', rejects: ['203.0.113', '203.0.113.256'] },
      },
      {
        command: String.raw`^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$`,
        description: 'An ISO 8601 date, `YYYY-MM-DD`. It does not know month lengths, so `2026-02-31` passes.',
        keywords: ['date', 'iso', 'iso 8601', 'yyyy-mm-dd', 'validate'],
        tryIt: { text: '2026-12-15', match: '2026-12-15', rejects: ['2026-13-01', '2026-1-5'] },
      },
      {
        command: '^#(?:[0-9a-fA-F]{3}){1,2}$',
        description: 'A CSS hex color with three or six digits.',
        keywords: ['color', 'colour', 'hex', 'css'],
        tryIt: { text: '#3fa9c0', match: '#3fa9c0', rejects: ['#3fa9', '3fa9c0'] },
      },
    ],
  },
];

/** The example line shown under an entry's description. */
export function exampleText(example: RegexExample): string {
  if (example.shown) return example.shown;
  if (example.replacement !== undefined) return `\`${example.text}\` becomes \`${example.result ?? ''}\``;
  const finds = `Finds \`${example.match ?? ''}\` in \`${example.text}\``;
  const rejects = (example.rejects ?? []).filter((text) => text !== '');
  return rejects.length > 0 ? `${finds}, not in ${rejects.map((text) => `\`${text}\``).join(' or ')}` : finds;
}

export const regexSections: readonly CheatsheetSection<RegexEntry>[] = sections.map((section) => ({
  title: section.title,
  entries: section.entries.map((entry) => (entry.tryIt ? { ...entry, example: exampleText(entry.tryIt) } : entry)),
}));
