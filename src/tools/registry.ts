import { asciiArtText } from './ascii-art-text';
import { base64FileConverter } from './base64-file-converter';
import { base64Text } from './base64-text';
import { basicAuthGenerator } from './basic-auth-generator';
import { bcrypt } from './bcrypt';
import { bip39Generator } from './bip39-generator';
import { caseConverter } from './case-converter';
import { categories } from './categories';
import { chmodCalculator } from './chmod-calculator';
import { chronometer } from './chronometer';
import { colorConverter } from './color-converter';
import { crontabGenerator } from './crontab-generator';
import { dateTimeConverter } from './date-time-converter';
import { deviceInformation } from './device-information';
import { dockerRunToCompose } from './docker-run-to-compose';
import { emailNormalizer } from './email-normalizer';
import { emojiPicker } from './emoji-picker';
import { etaCalculator } from './eta-calculator';
import { gitCheatsheet } from './git-cheatsheet';
import { hashText } from './hash-text';
import { hmacGenerator } from './hmac-generator';
import { htmlEntities } from './html-entities';
import { httpStatusCodes } from './http-status-codes';
import { ibanValidator } from './iban-validator';
import { integerBaseConverter } from './integer-base-converter';
import { ipv4AddressConverter } from './ipv4-address-converter';
import { ipv4RangeExpander } from './ipv4-range-expander';
import { ipv4SubnetCalculator } from './ipv4-subnet-calculator';
import { ipv6UlaGenerator } from './ipv6-ula-generator';
import { jsonDiff } from './json-diff';
import { jsonFormatter } from './json-formatter';
import { jsonToCsv } from './json-to-csv';
import { jsonToToml } from './json-to-toml';
import { jsonToXml } from './json-to-xml';
import { jsonToYaml } from './json-to-yaml';
import { jwtParser } from './jwt-parser';
import { listConverter } from './list-converter';
import { loremIpsumGenerator } from './lorem-ipsum-generator';
import { macAddressGenerator } from './mac-address-generator';
import { macAddressLookup } from './mac-address-lookup';
import { markdownToHtml } from './markdown-to-html';
import { mathEvaluator } from './math-evaluator';
import { metaTagGenerator } from './meta-tag-generator';
import { mimeTypes } from './mime-types';
import { numeronymGenerator } from './numeronym-generator';
import { otpCodeGenerator } from './otp-code-generator';
import { passwordStrengthAnalyser } from './password-strength-analyser';
import { pdfSignatureChecker } from './pdf-signature-checker';
import { percentageCalculator } from './percentage-calculator';
import { phoneParserAndFormatter } from './phone-parser-and-formatter';
import { qrCodeGenerator } from './qr-code-generator';
import { randomNumberGenerator } from './random-number-generator';
import { randomPortGenerator } from './random-port-generator';
import { regexCheatsheet } from './regex-cheatsheet';
import { regexTester } from './regex-tester';
import { romanNumeralConverter } from './roman-numeral-converter';
import { rsaKeyPairGenerator } from './rsa-key-pair-generator';
import { safelinkDecoder } from './safelink-decoder';
import { slugify } from './slugify';
import { sqlPrettify } from './sql-prettify';
import { stringObfuscator } from './string-obfuscator';
import { svgPlaceholderGenerator } from './svg-placeholder-generator';
import { temperatureConverter } from './temperature-converter';
import { textDiff } from './text-diff';
import { textEncryption } from './text-encryption';
import { textStatistics } from './text-statistics';
import { textToBinary } from './text-to-binary';
import { textToNatoAlphabet } from './text-to-nato-alphabet';
import { textToUnicode } from './text-to-unicode';
import { tokenGenerator } from './token-generator';
import { tomlToJson } from './toml-to-json';
import { tomlToYaml } from './toml-to-yaml';
import type { Category, CategoryId, Tool } from './types';
import { ulidGenerator } from './ulid-generator';
import { urlEncoder } from './url-encoder';
import { urlParser } from './url-parser';
import { userAgentParser } from './user-agent-parser';
import { uuidGenerator } from './uuid-generator';
import { wifiQrCodeGenerator } from './wifi-qr-code-generator';
import { xmlFormatter } from './xml-formatter';
import { xmlToJson } from './xml-to-json';
import { yamlToJson } from './yaml-to-json';
import { yamlToToml } from './yaml-to-toml';
import { yamlViewer } from './yaml-viewer';

/** Every tool in the app. To add one, create its folder and list it here. */
const registered: readonly Tool[] = [
  asciiArtText,
  base64FileConverter,
  base64Text,
  basicAuthGenerator,
  bcrypt,
  bip39Generator,
  caseConverter,
  chmodCalculator,
  chronometer,
  colorConverter,
  crontabGenerator,
  dateTimeConverter,
  deviceInformation,
  dockerRunToCompose,
  emailNormalizer,
  emojiPicker,
  etaCalculator,
  gitCheatsheet,
  hashText,
  hmacGenerator,
  htmlEntities,
  httpStatusCodes,
  ibanValidator,
  integerBaseConverter,
  ipv4AddressConverter,
  ipv4RangeExpander,
  ipv4SubnetCalculator,
  ipv6UlaGenerator,
  jsonDiff,
  jsonFormatter,
  jsonToCsv,
  jsonToToml,
  jsonToXml,
  jsonToYaml,
  jwtParser,
  listConverter,
  loremIpsumGenerator,
  macAddressGenerator,
  macAddressLookup,
  markdownToHtml,
  mathEvaluator,
  metaTagGenerator,
  mimeTypes,
  numeronymGenerator,
  otpCodeGenerator,
  passwordStrengthAnalyser,
  pdfSignatureChecker,
  percentageCalculator,
  phoneParserAndFormatter,
  qrCodeGenerator,
  randomNumberGenerator,
  randomPortGenerator,
  regexCheatsheet,
  regexTester,
  romanNumeralConverter,
  rsaKeyPairGenerator,
  safelinkDecoder,
  slugify,
  sqlPrettify,
  stringObfuscator,
  svgPlaceholderGenerator,
  temperatureConverter,
  textDiff,
  textEncryption,
  textStatistics,
  textToBinary,
  textToNatoAlphabet,
  textToUnicode,
  tokenGenerator,
  tomlToJson,
  tomlToYaml,
  ulidGenerator,
  urlEncoder,
  urlParser,
  userAgentParser,
  uuidGenerator,
  wifiQrCodeGenerator,
  xmlFormatter,
  xmlToJson,
  yamlToJson,
  yamlToToml,
  yamlViewer,
];

export const tools: readonly Tool[] = [...registered].sort((a, b) => a.name.localeCompare(b.name));

export function getTool(id: string): Tool | undefined {
  return tools.find((tool) => tool.id === id);
}

export function toolsInCategory(id: CategoryId): Tool[] {
  return tools.filter((tool) => tool.category === id);
}

/** Categories that have at least one tool, ordered by name. */
export function categoriesWithTools(): Category[] {
  return categories.filter((category) => tools.some((tool) => tool.category === category.id));
}

/**
 * Tools matching a search query. Every word of the query must appear in the
 * tool's name, summary, category or keywords. An empty query matches nothing.
 */
export function searchTools(query: string): Tool[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return tools.filter((tool) => {
    const haystack = [tool.name, tool.summary, tool.category, ...tool.keywords].join(' ').toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
