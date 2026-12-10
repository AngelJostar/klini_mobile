Pod::Spec.new do |s|
  s.name = 'KliniJCVital'
  s.version = '0.1.0'
  s.summary = 'Local JC Vital V8 foreground BLE bridge for Klini.'
  s.description = 'Private application integration of the user-supplied V8 SDK; no cloud transport or firmware update.'
  s.license = { :type => 'Proprietary', :file => 'ios/vendor/NOTICE.md' }
  s.author = 'Klini'
  s.homepage = 'https://klini.us'
  # Expo autolinking installs this private module with :path. Match the local
  # module template's empty source metadata; this pod is not remotely published.
  s.source = { :git => '' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreBluetooth', 'Foundation', 'UIKit'
  s.source_files = 'ios/**/*.{h,m,swift}'
  s.requires_arc = true
  s.public_header_files = 'ios/KJVCodec.h'
  s.private_header_files = 'ios/vendor/*.h'
  s.preserve_paths = 'ios/vendor/libBleSDK.a', 'ios/vendor/NOTICE.md'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
  # The supplied archive contains iPhone arm64 only. Never feed it to a Simulator
  # linker or change global EXCLUDED_ARCHS. KJVCodec has a Simulator-only stub.
  # Evaluate this path at pod installation on the build host, not on this PC.
  vendor_library = File.join(__dir__, 'ios', 'vendor', 'libBleSDK.a')
  s.user_target_xcconfig = {
    'OTHER_LDFLAGS[sdk=iphoneos*]' => "$(inherited) -force_load \"#{vendor_library}\""
  }
end
