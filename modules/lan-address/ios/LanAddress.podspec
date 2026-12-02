Pod::Spec.new do |s|
  s.name           = 'LanAddress'
  s.version        = '1.0.0'
  s.summary        = "The phone's own IPv4 addresses on Wi-Fi and Ethernet"
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'mmPos'
  s.homepage       = 'https://mmpos.novacoders.cc'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
