import type { Tool } from '../types';
import { MimeTypesScreen } from './screen';

export const mimeTypes: Tool = {
  id: 'mime-types',
  name: 'MIME types',
  category: 'web',
  summary: 'Look up media types and file extensions',
  keywords: [
    'mime',
    'mime type',
    'media type',
    'content type',
    'content-type',
    'extension',
    'file extension',
    'file type',
    'iana',
    'mimetype',
  ],
  icon: 'doc.text.magnifyingglass',
  Screen: MimeTypesScreen,
};
