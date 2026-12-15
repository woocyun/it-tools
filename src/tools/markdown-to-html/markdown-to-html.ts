import MarkdownIt, { type MarkdownIt as Parser, type Token } from 'markdown-it';

export type MarkdownOptions = {
  /** GitHub Flavored Markdown tables. */
  tables: boolean;
  /** `~~struck~~` text. */
  strikethrough: boolean;
  /** `- [ ]` and `- [x]` list items shown as check boxes. */
  taskLists: boolean;
  /** Bare `https://`, `www.` and email addresses become links. */
  autolinks: boolean;
  /** Raw HTML in the Markdown is passed through. When off it is escaped and shows as text. */
  rawHtml: boolean;
  /** Wraps the result in a minimal HTML document. */
  fullDocument: boolean;
};

export const defaultOptions: MarkdownOptions = {
  tables: true,
  strikethrough: true,
  taskLists: true,
  autolinks: true,
  rawHtml: false,
  fullDocument: false,
};

const TASK_MARKER = /^\[([ xX])\][ \t]/;

/**
 * Turns list items that start with `[ ]` or `[x]` into disabled check boxes, as GitHub
 * does. Only the first paragraph of an item is looked at.
 */
function taskLists(md: Parser) {
  md.core.ruler.after('inline', 'task_lists', (state) => {
    const tokens = state.tokens;
    for (let i = 2; i < tokens.length; i++) {
      const inline = tokens[i];
      if (
        inline.type !== 'inline' ||
        tokens[i - 1].type !== 'paragraph_open' ||
        tokens[i - 2].type !== 'list_item_open'
      ) {
        continue;
      }
      const first = inline.children?.[0];
      const marker = first?.type === 'text' ? TASK_MARKER.exec(first.content) : null;
      if (!first || !marker) continue;

      first.content = first.content.slice(marker[0].length);
      const checkbox = new state.Token('html_inline', '', 0);
      checkbox.content = marker[1] === ' ' ? '<input type="checkbox" disabled> ' : '<input type="checkbox" checked disabled> ';
      inline.children!.unshift(checkbox);
      tokens[i - 2].attrJoin('class', 'task-list-item');
      const list = listOpening(tokens, i - 2);
      if (list) list.attrJoin('class', 'contains-task-list');
    }
  });
}

/** The `<ul>` or `<ol>` that a list item belongs to. */
function listOpening(tokens: Token[], itemIndex: number): Token | undefined {
  const level = tokens[itemIndex].level - 1;
  for (let j = itemIndex - 1; j >= 0; j--) {
    const token = tokens[j];
    if (token.level === level && (token.type === 'bullet_list_open' || token.type === 'ordered_list_open')) {
      // Mark a list once, however many of its items are tasks.
      return String(token.attrGet('class') ?? '').includes('contains-task-list') ? undefined : token;
    }
  }
  return undefined;
}

function createParser(options: MarkdownOptions): Parser {
  const md = new MarkdownIt('default', {
    html: options.rawHtml,
    linkify: options.autolinks,
    typographer: false,
  });
  const off: string[] = [];
  if (!options.tables) off.push('table');
  if (!options.strikethrough) off.push('strikethrough');
  if (off.length > 0) md.disable(off);
  if (options.taskLists) md.use(taskLists);
  if (options.autolinks) {
    // GFM links bare addresses only when they start with a scheme or `www.`, not every
    // word that looks like a domain, such as `example.com`.
    md.linkify.set({ fuzzyLink: true, fuzzyEmail: true, fuzzyIP: false });
    const match = md.linkify.match.bind(md.linkify);
    md.linkify.match = (text: string) =>
      (match(text) ?? []).filter((link) => link.schema !== '' || /^www\./i.test(link.raw));
  }
  return md;
}

const parsers = new Map<string, Parser>();

function parserFor(options: MarkdownOptions): Parser {
  const key = [options.tables, options.strikethrough, options.taskLists, options.autolinks, options.rawHtml].join();
  let md = parsers.get(key);
  if (!md) {
    md = createParser(options);
    parsers.set(key, md);
  }
  return md;
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** The plain text of the first heading, for the document's title. */
function firstHeading(tokens: Token[]): string | null {
  const index = tokens.findIndex((token) => token.type === 'heading_open');
  if (index < 0) return null;
  const text = (tokens[index + 1]?.children ?? [])
    .filter((child) => child.type === 'text' || child.type === 'code_inline' || child.type === 'text_special')
    .map((child) => child.content)
    .join('')
    .trim();
  return text === '' ? null : text;
}

export function wrapDocument(body: string, title: string): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    '</head>',
    '<body>',
    body.endsWith('\n') ? body.slice(0, -1) : body,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

export type Conversion = {
  /** The HTML to copy: a fragment, or a whole document when `fullDocument` is on. */
  html: string;
  /** The converted Markdown on its own, for a preview. */
  body: string;
};

export function markdownToHtml(markdown: string, options: MarkdownOptions = defaultOptions): Conversion {
  const md = parserFor(options);
  const env = {};
  const tokens = md.parse(markdown, env);
  const body = md.renderer.render(tokens, md.options, env);
  const html = options.fullDocument ? wrapDocument(body, firstHeading(tokens) ?? 'Document') : body;
  return { html, body };
}
