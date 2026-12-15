import type { Tool } from '../types';
import { SafelinkDecoderScreen } from './screen';

export const safelinkDecoder: Tool = {
  id: 'safelink-decoder',
  name: 'Safelink decoder',
  category: 'web',
  summary: 'Unwrap links rewritten by email scanners',
  keywords: [
    'safelinks',
    'safe links',
    'outlook',
    'office 365',
    'microsoft',
    'defender',
    'proofpoint',
    'urldefense',
    'url defense',
    'google',
    'redirect',
    'unwrap',
    'decode',
    'email',
    'phishing',
    'link',
  ],
  icon: 'envelope.badge.shield.half.filled',
  Screen: SafelinkDecoderScreen,
};
