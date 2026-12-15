import type { Tool } from '../types';
import { PdfSignatureCheckerScreen } from './screen';

export const pdfSignatureChecker: Tool = {
  id: 'pdf-signature-checker',
  name: 'PDF signature checker',
  category: 'crypto',
  summary: 'Checks the digital signatures in a PDF',
  keywords: ['pdf', 'signature', 'signed', 'digital signature', 'certificate', 'x509', 'x.509', 'pkcs7', 'pkcs#7', 'cms', 'cades', 'pades', 'verify', 'esign'],
  icon: 'checkmark.seal.text.page',
  Screen: PdfSignatureCheckerScreen,
};
