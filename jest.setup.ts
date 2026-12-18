// AES comes from CryptoKit and CommonCrypto on the device, which Jest cannot reach: every test gets Node's AES in
// their place, from src/crypto/__mocks__/aes-platform.ts.
jest.mock('./src/crypto/aes-platform');
