import type { Tool } from '../types';
import { OtpCodeGeneratorScreen } from './screen';

export const otpCodeGenerator: Tool = {
  id: 'otp-code-generator',
  name: 'OTP code generator',
  category: 'web',
  summary: 'TOTP and HOTP codes for two-factor sign-in',
  keywords: ['totp', 'hotp', 'otp', '2fa', 'mfa', 'authenticator', 'one-time password', 'two-factor', 'otpauth', 'base32', 'secret'],
  icon: 'lock.rotation',
  Screen: OtpCodeGeneratorScreen,
};
