/** Escapes text for element content: `&`, `<`, and `>` so that `]]>` cannot appear. */
export function escapeText(text: string): string {
  return text.replace(/[&<>]/g, (char) => (char === '&' ? '&amp;' : char === '<' ? '&lt;' : '&gt;'));
}

/**
 * Escapes text for an attribute value in the given quotes. Tabs and line breaks are written as character references,
 * since a parser would turn them into spaces.
 */
export function escapeAttribute(text: string, quote: '"' | "'" = '"'): string {
  return text.replace(quote === '"' ? /[&<"\t\n\r]/g : /[&<'\t\n\r]/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '"':
        return '&quot;';
      case "'":
        return '&apos;';
      default:
        return `&#${char.charCodeAt(0)};`;
    }
  });
}
