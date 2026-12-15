import type { Tool } from '../types';
import { DeviceInformationScreen } from './screen';

export const deviceInformation: Tool = {
  id: 'device-information',
  name: 'Device information',
  category: 'web',
  summary: 'See this device, its screen and its settings',
  keywords: [
    'device',
    'screen',
    'display',
    'resolution',
    'pixels',
    'locale',
    'language',
    'region',
    'time zone',
    'system',
    'ios',
    'version',
    'model',
    'info',
    'accessibility',
    'battery',
    'user agent',
    'bug report',
  ],
  icon: 'iphone.gen3',
  Screen: DeviceInformationScreen,
};
