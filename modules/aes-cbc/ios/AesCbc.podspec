Pod::Spec.new do |s|
  s.name           = 'AesCbc'
  s.version        = '1.0.0'
  s.summary        = 'AES-CBC with PKCS#7 padding from Apple CommonCrypto'
  s.description    = 'The app\'s own Expo module: AES-CBC for the OpenSSL format of the text encryption tool.'
  s.author         = 'The IT Tools for iOS contributors'
  s.homepage       = 'https://github.com/woocyun/it-tools'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.swift'
end
