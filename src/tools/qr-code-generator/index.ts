import type { Tool } from '../types';
import { QrCodeGeneratorScreen } from './screen';

export const qrCodeGenerator: Tool = {
  id: 'qr-code-generator',
  name: 'QR code generator',
  category: 'images',
  summary: 'QR codes for text and URLs',
  keywords: ['qr', 'qrcode', 'barcode', '2d', 'matrix', 'scan', 'link', 'image', 'png', 'error correction'],
  icon: 'qrcode',
  Screen: QrCodeGeneratorScreen,
};
