Pod::Spec.new do |s|
  s.name = 'KliniTranstek'
  s.version = '0.1.0'
  s.summary = 'Private Transtek scale integration for Klini.'
  s.description = 'Local read-only weight bridge using the user-supplied device SDK. No cloud transport, firmware or body composition calculation.'
  s.license = { :type => 'Proprietary', :file => 'ios/vendor/NOTICE.md' }
  s.author = 'Klini'
  s.homepage = 'https://klini.us'
  s.source = { :git => '' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreBluetooth', 'Foundation', 'Security', 'UIKit'
  s.source_files = 'ios/*.{h,m,swift}'
  s.public_header_files = 'ios/KTSTranstekBridge.h'
  s.vendored_frameworks = 'ios/vendor/LSBluetoothPlugin.xcframework'
  s.requires_arc = true
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
