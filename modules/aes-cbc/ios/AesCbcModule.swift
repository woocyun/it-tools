import CommonCrypto
import ExpoModulesCore

/**
 AES-CBC with PKCS#7 padding from Apple's CommonCrypto, for the OpenSSL format of the text encryption tool.
 CryptoKit has no CBC, and expo-crypto offers only GCM. Keeping AES in Apple's own libraries means the app
 ships no encryption of its own, which is what its export compliance answers say.
 */
public class AesCbcModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AesCbc")

    AsyncFunction("encrypt") { (key: Data, iv: Data, input: Data) throws -> Data in
      try crypt(CCOperation(kCCEncrypt), key: key, iv: iv, input: input)
    }

    AsyncFunction("decrypt") { (key: Data, iv: Data, input: Data) throws -> Data in
      try crypt(CCOperation(kCCDecrypt), key: key, iv: iv, input: input)
    }
  }
}

private let keySizes = [kCCKeySizeAES128, kCCKeySizeAES192, kCCKeySizeAES256]

private func crypt(_ operation: CCOperation, key: Data, iv: Data, input: Data) throws -> Data {
  guard keySizes.contains(key.count) else {
    throw InvalidKeySizeException(key.count)
  }
  guard iv.count == kCCBlockSizeAES128 else {
    throw InvalidIvSizeException(iv.count)
  }

  // Padding adds at most one block when encrypting; decrypting only removes bytes.
  let capacity = input.count + kCCBlockSizeAES128
  var output = Data(count: capacity)
  var written = 0
  let status = output.withUnsafeMutableBytes { outBytes in
    key.withUnsafeBytes { keyBytes in
      iv.withUnsafeBytes { ivBytes in
        input.withUnsafeBytes { inBytes in
          CCCrypt(
            operation,
            CCAlgorithm(kCCAlgorithmAES),
            CCOptions(kCCOptionPKCS7Padding),
            keyBytes.baseAddress, key.count,
            ivBytes.baseAddress,
            inBytes.baseAddress, input.count,
            outBytes.baseAddress, capacity,
            &written
          )
        }
      }
    }
  }
  guard status == CCCryptorStatus(kCCSuccess) else {
    // A wrong key or a changed ciphertext shows up here as bad padding (kCCDecodeError).
    throw CryptFailedException(status)
  }
  return output.prefix(written)
}

internal final class InvalidKeySizeException: GenericException<Int> {
  override var reason: String {
    "An AES key is 16, 24 or 32 bytes, not \(param)"
  }
}

internal final class InvalidIvSizeException: GenericException<Int> {
  override var reason: String {
    "An AES-CBC IV is 16 bytes, not \(param)"
  }
}

internal final class CryptFailedException: GenericException<CCCryptorStatus> {
  override var reason: String {
    "CommonCrypto could not run AES-CBC (status \(param))"
  }
}
