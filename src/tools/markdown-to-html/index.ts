import type { Tool } from '../types';
import { MarkdownToHtmlScreen } from './screen';

export const markdownToHtml: Tool = {
  id: 'markdown-to-html',
  name: 'Markdown to HTML',
  category: 'converter',
  summary: 'Convert Markdown to HTML, with a preview',
  keywords: ['markdown', 'md', 'html', 'commonmark', 'gfm', 'github', 'render', 'preview', 'convert'],
  icon: 'doc.richtext',
  Screen: MarkdownToHtmlScreen,
};
