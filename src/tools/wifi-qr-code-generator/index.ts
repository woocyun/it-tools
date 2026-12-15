import type { Tool } from '../types';
import { WifiQrCodeGeneratorScreen } from './screen';

export const wifiQrCodeGenerator: Tool = {
  id: 'wifi-qr-code-generator',
  name: 'Wi-Fi QR code generator',
  category: 'images',
  summary: 'QR codes that join a Wi-Fi network',
  keywords: ['wifi', 'wi-fi', 'wlan', 'wireless', 'network', 'ssid', 'password', 'wpa', 'wpa2', 'wpa3', 'wep', 'qr', 'qrcode', 'join', 'guest', 'scan'],
  icon: 'wifi',
  Screen: WifiQrCodeGeneratorScreen,
};
