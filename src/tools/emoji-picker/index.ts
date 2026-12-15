import type { Tool } from '../types';
import { EmojiPickerScreen } from './screen';

export const emojiPicker: Tool = {
  id: 'emoji-picker',
  name: 'Emoji picker',
  category: 'text',
  summary: 'Find an emoji and copy it or its code',
  keywords: [
    'emoji',
    'emoticon',
    'smiley',
    'unicode',
    'symbol',
    'skin tone',
    'code point',
    'escape',
    'flag',
    'pictograph',
  ],
  icon: 'face.smiling',
  Screen: EmojiPickerScreen,
};
