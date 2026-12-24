Pod::Spec.new do |s|
  s.name           = 'LanServer'
  s.version        = '1.0.0'
  s.summary        = 'Accepts connections from other devices on the local network'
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
