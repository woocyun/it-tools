import { base64ToBytes, bytesToBase64 } from '@/encoding/base64';
import { bytesToHex, utf8Decode, utf8Encode } from '@/encoding/utf8';

export type Base64Variant = 'standard' | 'url-safe';

/**
 * Encodes the UTF-8 bytes of `text`.
 *
 * Standard Base64 uses `+` and `/` and is padded with `=`. URL-safe Base64
 * uses `-` and `_` and leaves out the padding, as JSON Web Tokens do.
 */
export function encodeText(text: string, variant: Base64Variant): string {
  const urlSafe = variant === 'url-safe';
  return bytesToBase64(utf8Encode(text), { urlSafe, padding: !urlSafe });
}

export type DecodeResult =
  | { ok: true; kind: 'text'; value: string }
  /** The bytes are not UTF-8, so they are shown as hex. */
  | { ok: true; kind: 'binary'; value: string; byteCount: number }
  | { ok: false; error: string };

/** Decodes Base64 in either alphabet and reads the bytes as UTF-8 text. */
export function decodeText(input: string): DecodeResult {
  const result = base64ToBytes(input);
  if (!result.ok) return result;
  const text = utf8Decode(result.bytes);
  if (text !== null) return { ok: true, kind: 'text', value: text };
  return { ok: true, kind: 'binary', value: bytesToHex(result.bytes), byteCount: result.bytes.length };
}
