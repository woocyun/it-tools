/**
 * The page shown in the preview. Its Content-Security-Policy, the first thing in the page,
 * blocks scripts, frames, fonts, media and every remote load. Only inline styles and
 * images written as `data:` URLs are allowed. The web view also has JavaScript turned off
 * and refuses every navigation, so a link or form cannot leave the page.
 */
export const PREVIEW_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export type PreviewColors = {
  text: string;
  textSecondary: string;
  background: string;
  separator: string;
  accent: string;
  code: string;
};

export function previewDocument(body: string, colors: PreviewColors, dark: boolean): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}">
<meta http-equiv="x-dns-prefetch-control" content="off">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta name="color-scheme" content="${dark ? 'dark' : 'light'}">
<style>
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; padding: 14px; font: -apple-system-body; color: ${colors.text}; background: ${colors.background};
  overflow-wrap: break-word; }
body > :first-child { margin-top: 0; }
body > :last-child { margin-bottom: 0; }
a { color: ${colors.accent}; }
h1, h2 { border-bottom: 1px solid ${colors.separator}; padding-bottom: 0.2em; }
code, pre { font-family: ui-monospace, Menlo, monospace; font-size: 0.9em; background: ${colors.code}; border-radius: 4px; }
code { padding: 0.1em 0.3em; }
pre { padding: 10px; overflow-x: auto; }
pre code { padding: 0; background: none; }
blockquote { margin-left: 0; padding-left: 12px; border-left: 3px solid ${colors.separator}; color: ${colors.textSecondary}; }
table { border-collapse: collapse; display: block; overflow-x: auto; }
th, td { border: 1px solid ${colors.separator}; padding: 4px 8px; }
img { max-width: 100%; }
hr { border: 0; border-top: 1px solid ${colors.separator}; }
.task-list-item { list-style: none; }
.contains-task-list { padding-left: 1.2em; }
.task-list-item input { margin: 0 0.3em 0 -1.2em; }
</style>
</head>
<body>
${body}</body>
</html>
`;
}
