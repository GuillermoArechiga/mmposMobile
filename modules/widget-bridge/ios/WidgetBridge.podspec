Pod::Spec.new do |s|
  s.name           = 'WidgetBridge'
  s.version        = '1.0.0'
  s.summary        = 'The keychain group the app shares with its home screen widget'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'mmPos'
  s.homepage       = 'https://mmpos.cc'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
