import { defaultOptions, escapeHtml, markdownToHtml, type MarkdownOptions } from './markdown-to-html';
import { PREVIEW_POLICY, previewDocument } from './preview-document';

function html(markdown: string, options: Partial<MarkdownOptions> = {}): string {
  return markdownToHtml(markdown, { ...defaultOptions, ...options }).html;
}

const commonMark: Partial<MarkdownOptions> = {
  tables: false,
  strikethrough: false,
  taskLists: false,
  autolinks: false,
  rawHtml: true,
};

describe('CommonMark', () => {
  // Examples from the CommonMark specification, with HTML5 void elements (`<br>`, `<img>`).
  const examples: [string, string][] = [
    ['\tfoo\tbaz\t\tbim\n', '<pre><code>foo\tbaz\t\tbim\n</code></pre>\n'],
    ['- foo\n- bar\n+ baz\n', '<ul>\n<li>foo</li>\n<li>bar</li>\n</ul>\n<ul>\n<li>baz</li>\n</ul>\n'],
    ['Foo *bar*\n=========\n', '<h1>Foo <em>bar</em></h1>\n'],
    ['# foo *bar* \\*baz\\*\n', '<h1>foo <em>bar</em> *baz*</h1>\n'],
    ['> # Foo\n> bar\n> baz\n', '<blockquote>\n<h1>Foo</h1>\n<p>bar\nbaz</p>\n</blockquote>\n'],
    ['*foo`*`\n', '<p>*foo<code>*</code></p>\n'],
    ['`` foo ` bar ``\n', '<p><code>foo ` bar</code></p>\n'],
    ['***foo** bar*\n', '<p><em><strong>foo</strong> bar</em></p>\n'],
    ['[foo]: /url "title"\n\n[foo]\n', '<p><a href="/url" title="title">foo</a></p>\n'],
    ['[link](/uri "title")\n', '<p><a href="/uri" title="title">link</a></p>\n'],
    ['![foo](/url "title")\n', '<p><img src="/url" alt="foo" title="title"></p>\n'],
    ['<http://foo.bar.baz>\n', '<p><a href="http://foo.bar.baz">http://foo.bar.baz</a></p>\n'],
    ['&copy; &#35; &#x22;\n', '<p>\u00a9 # &quot;</p>\n'],
    ['foo  \nbaz\n', '<p>foo<br>\nbaz</p>\n'],
    ['```ruby\ndef foo(x)\n  return 3\nend\n```\n', '<pre><code class="language-ruby">def foo(x)\n  return 3\nend\n</code></pre>\n'],
    ['1. a\n\n   b\n2. c\n', '<ol>\n<li>\n<p>a</p>\n<p>b</p>\n</li>\n<li>\n<p>c</p>\n</li>\n</ol>\n'],
    ['<table><tr><td>\n<pre>\n**Hello**,\n\n_world_.\n</pre>\n</td></tr></table>\n',
      '<table><tr><td>\n<pre>\n**Hello**,\n<p><em>world</em>.\n</pre></p>\n</td></tr></table>\n'],
    ['***\n---\n___\n', '<hr>\n<hr>\n<hr>\n'],
  ];

  it.each(examples)('converts %j', (markdown, expected) => {
    expect(html(markdown, commonMark)).toBe(expected);
  });

  it('does not link to javascript: URLs', () => {
    expect(html('[a](javascript:alert(1))')).toBe('<p>[a](javascript:alert(1))</p>\n');
  });

  it('gives an empty result for empty input', () => {
    expect(html('')).toBe('');
  });
});

describe('GFM options', () => {
  const table = '| a | b |\n| --- | :-: |\n| 1 | 2 |\n';

  it('makes tables when on', () => {
    expect(html(table)).toBe(
      '<table>\n<thead>\n<tr>\n<th>a</th>\n<th style="text-align:center">b</th>\n</tr>\n</thead>\n' +
        '<tbody>\n<tr>\n<td>1</td>\n<td style="text-align:center">2</td>\n</tr>\n</tbody>\n</table>\n',
    );
  });

  it('leaves tables as text when off', () => {
    expect(html(table, { tables: false })).toBe('<p>| a | b |\n| --- | :-: |\n| 1 | 2 |</p>\n');
  });

  it('strikes through text when on, and not when off', () => {
    expect(html('~~gone~~')).toBe('<p><s>gone</s></p>\n');
    expect(html('~~gone~~', { strikethrough: false })).toBe('<p>~~gone~~</p>\n');
  });

  it('makes task list check boxes when on', () => {
    expect(html('- [ ] todo\n- [x] done\n- plain\n')).toBe(
      '<ul class="contains-task-list">\n' +
        '<li class="task-list-item"><input type="checkbox" disabled> todo</li>\n' +
        '<li class="task-list-item"><input type="checkbox" checked disabled> done</li>\n' +
        '<li>plain</li>\n</ul>\n',
    );
  });

  it('marks nested task lists on their own list', () => {
    expect(html('- a\n  - [X] b\n')).toBe(
      '<ul>\n<li>a\n<ul class="contains-task-list">\n' +
        '<li class="task-list-item"><input type="checkbox" checked disabled> b</li>\n</ul>\n</li>\n</ul>\n',
    );
  });

  it('needs a space after the box, and only at the start of an item', () => {
    expect(html('- [x]done\n')).toBe('<ul>\n<li>[x]done</li>\n</ul>\n');
    expect(html('[x] not in a list\n')).toBe('<p>[x] not in a list</p>\n');
  });

  it('leaves task markers as text when off', () => {
    expect(html('- [ ] todo\n', { taskLists: false })).toBe('<ul>\n<li>[ ] todo</li>\n</ul>\n');
  });

  it('links bare URLs, www. addresses and emails when on', () => {
    expect(html('see https://example.com/a?b=1 or www.example.org or me@example.net')).toBe(
      '<p>see <a href="https://example.com/a?b=1">https://example.com/a?b=1</a> or ' +
        '<a href="http://www.example.org">www.example.org</a> or ' +
        '<a href="mailto:me@example.net">me@example.net</a></p>\n',
    );
  });

  it('does not link a bare domain without www.', () => {
    expect(html('example.com')).toBe('<p>example.com</p>\n');
  });

  it('leaves bare URLs as text when autolinks are off', () => {
    expect(html('https://example.com www.example.org', { autolinks: false })).toBe(
      '<p>https://example.com www.example.org</p>\n',
    );
  });
});

describe('raw HTML', () => {
  it('escapes it by default', () => {
    expect(html('<div onclick="x()">hi</div>\n\na <b>b</b> <script>alert(1)</script>')).toBe(
      '<p>&lt;div onclick=&quot;x()&quot;&gt;hi&lt;/div&gt;</p>\n' +
        '<p>a &lt;b&gt;b&lt;/b&gt; &lt;script&gt;alert(1)&lt;/script&gt;</p>\n',
    );
  });

  it('passes it through when allowed', () => {
    expect(html('<div>hi</div>\n\na <b>b</b>', { rawHtml: true })).toBe('<div>hi</div>\n<p>a <b>b</b></p>\n');
  });
});

describe('full document', () => {
  it('wraps the result, titled by the first heading', () => {
    const result = markdownToHtml('Intro\n\n## A `<b>` & c\n\ntext\n', { ...defaultOptions, fullDocument: true });
    expect(result.html).toBe(
      '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
        '<title>A &lt;b&gt; &amp; c</title>\n</head>\n<body>\n' +
        '<p>Intro</p>\n<h2>A <code>&lt;b&gt;</code> &amp; c</h2>\n<p>text</p>\n</body>\n</html>\n',
    );
    expect(result.body).toBe('<p>Intro</p>\n<h2>A <code>&lt;b&gt;</code> &amp; c</h2>\n<p>text</p>\n');
  });

  it('uses a plain title when there is no heading', () => {
    expect(html('hi', { fullDocument: true })).toContain('<title>Document</title>');
  });
});

describe('preview document', () => {
  const colors = {
    text: '#000',
    textSecondary: '#666',
    background: '#fff',
    separator: '#ccc',
    accent: '#00f',
    code: '#eee',
  };

  it('puts a strict policy first in the head', () => {
    const page = previewDocument('<p>x</p>\n', colors, false);
    expect(page.indexOf('Content-Security-Policy')).toBeLessThan(page.indexOf('<style>'));
    expect(page.indexOf('Content-Security-Policy')).toBeLessThan(page.indexOf('<p>x</p>'));
    expect(PREVIEW_POLICY).toContain("default-src 'none'");
    expect(PREVIEW_POLICY).toContain('img-src data:');
    expect(PREVIEW_POLICY).not.toMatch(/script-src|https?:|\*/);
  });
});

describe('escapeHtml', () => {
  it('escapes markup characters', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });
});

describe('large input', () => {
  it('converts a few hundred KB quickly', () => {
    const markdown = '# Title\n\nSome *text* with `code` and a [link](https://example.com).\n\n- item\n- [ ] task\n\n'.repeat(4000);
    const start = Date.now();
    const result = markdownToHtml(markdown);
    expect(markdown.length).toBeGreaterThan(300_000);
    expect(result.html.length).toBeGreaterThan(markdown.length);
    expect(Date.now() - start).toBeLessThan(5000);
  });
});
