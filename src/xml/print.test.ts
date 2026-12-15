import { escapeAttribute, escapeText } from './escape';
import { parseXml } from './parse';
import { countKeptAsWritten, printXml, type PrintOptions } from './print';
import type { XmlDocument } from './types';

function documentOf(text: string): XmlDocument {
  const result = parseXml(text);
  if (!result.ok || !result.document) throw new Error('The test input is not XML');
  return result.document;
}

const format = (text: string, options: Partial<PrintOptions> = {}) =>
  printXml(documentOf(text), { indent: '2', collapseEmpty: false, ...options });
const minify = (text: string, options: Partial<PrintOptions> = {}) => format(text, { indent: null, ...options });

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE catalog [
  <!ENTITY pub "Example Press">
]>
<!-- A small catalogue -->
<catalog   xmlns="urn:example"  updated='2026-01-01'>
    <?render mode="list"?>
  <book id="b1"><title>XML &amp; you</title>
     <price currency="EUR">12.50</price><empty></empty><closed/>
       <blurb>A <em>very</em> good   read.</blurb>
    <code xml:space="preserve">
  if (a &lt; b) {
    go();
  }
</code>
    <script><![CDATA[ x < 1 && y ]]></script>
  </book>
  <!-- end -->
</catalog>
<?trailer done?>`;

describe('printXml', () => {
  it('indents elements and keeps everything else as written', () => {
    expect(format(SAMPLE)).toBe(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE catalog [
  <!ENTITY pub "Example Press">
]>
<!-- A small catalogue -->
<catalog xmlns="urn:example" updated='2026-01-01'>
  <?render mode="list"?>
  <book id="b1">
    <title>XML &amp; you</title>
    <price currency="EUR">12.50</price>
    <empty></empty>
    <closed/>
    <blurb>A <em>very</em> good   read.</blurb>
    <code xml:space="preserve">
  if (a &lt; b) {
    go();
  }
</code>
    <script><![CDATA[ x < 1 && y ]]></script>
  </book>
  <!-- end -->
</catalog>
<?trailer done?>`);
  });

  it('minifies', () => {
    expect(minify(SAMPLE)).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE catalog [\n  <!ENTITY pub "Example Press">\n]>' +
        "<!-- A small catalogue --><catalog xmlns=\"urn:example\" updated='2026-01-01'><?render mode=\"list\"?>" +
        '<book id="b1"><title>XML &amp; you</title><price currency="EUR">12.50</price><empty></empty><closed/>' +
        '<blurb>A <em>very</em> good   read.</blurb><code xml:space="preserve">\n  if (a &lt; b) {\n    go();\n  }\n</code>' +
        '<script><![CDATA[ x < 1 && y ]]></script></book><!-- end --></catalog><?trailer done?>',
    );
  });

  it('uses the chosen indent', () => {
    expect(format('<a><b><c/></b></a>', { indent: '4' })).toBe('<a>\n    <b>\n        <c/>\n    </b>\n</a>');
    expect(format('<a><b><c/></b></a>', { indent: 'tab' })).toBe('<a>\n\t<b>\n\t\t<c/>\n\t</b>\n</a>');
  });

  it('collapses empty elements when asked', () => {
    expect(format('<a><b></b><c x="1"></c><d> </d></a>', { collapseEmpty: true })).toBe(
      '<a>\n  <b/>\n  <c x="1"/>\n  <d> </d>\n</a>',
    );
    expect(minify('<a><b></b></a>', { collapseEmpty: true })).toBe('<a><b/></a>');
    // Not under xml:space="preserve" or inside mixed content.
    expect(format('<a xml:space="preserve"><b></b></a>', { collapseEmpty: true })).toBe('<a xml:space="preserve"><b></b></a>');
    expect(format('<p>x<b></b></p>', { collapseEmpty: true })).toBe('<p>x<b></b></p>');
  });

  it('keeps text, mixed content and preserved space byte for byte', () => {
    const kept = [
      '<p>  Leading and trailing  </p>',
      '<p>Some <b>bold</b>\n   <i>and</i> italic</p>',
      '<pre xml:space="preserve">\n  <line>  one </line>\n\t<line/>\n</pre>',
      '<x>&#32;<y/></x>',
      '<w><![CDATA[ ]]><v/></w>',
      '<t>\r\n</t>',
    ];
    const text = `<root>\n${kept.join('\n')}\n</root>`;
    for (const options of [{}, { indent: null }, { indent: 'tab' as const, collapseEmpty: true }]) {
      const output = format(text, options);
      for (const part of kept) expect(output).toContain(part);
    }
    expect(countKeptAsWritten(documentOf(text))).toBe(4);
  });

  it('lets xml:space="default" end a preserved part', () => {
    expect(format('<a xml:space="preserve"> <b xml:space="default"> <c/> </b> </a>')).toBe(
      '<a xml:space="preserve"> <b xml:space="default"> <c/> </b> </a>',
    );
    expect(format('<a xml:space="default"><b xml:space="preserve"> <c/> </b></a>')).toBe(
      '<a xml:space="default">\n  <b xml:space="preserve"> <c/> </b>\n</a>',
    );
  });

  it('gives back the minified original when the formatted text is minified', () => {
    const samples = [
      SAMPLE,
      '<a>\n  <b>text</b>\n\n\n  <!--c-->\n  <d><e/></d>\n</a>',
      '<r><m>x <i>y</i> z</m><n>\n</n></r>',
      '<s:r xmlns:s="urn:s"><s:item s:id="1"/></s:r>',
    ];
    for (const sample of samples) {
      for (const indent of ['2', '4', 'tab'] as const) {
        for (const collapseEmpty of [false, true]) {
          const formatted = format(sample, { indent, collapseEmpty });
          expect(minify(formatted, { collapseEmpty })).toBe(minify(sample, { collapseEmpty }));
          expect(format(formatted, { indent, collapseEmpty })).toBe(formatted);
        }
      }
    }
  });

  it('normalizes only the whitespace inside tags', () => {
    expect(format('<a\n  x = "1"\n\ty=\'2 \n 3\'  />')).toBe('<a x="1" y=\'2 \n 3\'/>');
    expect(format('<a></a  >')).toBe('<a></a>');
  });
});

describe('escapeText and escapeAttribute', () => {
  it('escape text that reads back as the same value', () => {
    const value = 'a < b && c > d ]]> "q" \'s\'\ttab\nline';
    for (const quote of ['"', "'"] as const) {
      const document = documentOf(`<a v=${quote}${escapeAttribute(value, quote)}${quote}>${escapeText(value)}</a>`);
      expect(document.root.attributes[0].value).toBe(value);
      expect(document.root.children[0]).toMatchObject({ type: 'text', value });
    }
  });
});
