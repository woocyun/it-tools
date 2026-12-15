/**
 * Blocks scripts, frames, fonts, media and every remote load. Only inline styles and images written as `data:` URLs
 * are allowed. The web view also has JavaScript turned off and refuses every navigation.
 */
export const PREVIEW_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** A page that shows the image, given as a Base64 `data:` URI, scaled down to fit and centred. */
export function previewPage(dataUri: string, background: string, dark: boolean): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta name="color-scheme" content="${dark ? 'dark' : 'light'}">
<style>
html, body { margin: 0; height: 100%; background: ${background}; }
body { display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; }
img { max-width: 100%; max-height: 100%; object-fit: contain; }
</style>
</head>
<body><img src="${dataUri}" alt=""></body>
</html>
`;
}
