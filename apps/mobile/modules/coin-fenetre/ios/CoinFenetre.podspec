Pod::Spec.new do |s|
  s.name           = 'CoinFenetre'
  s.version        = '1.0.0'
  s.summary        = 'Place prise par les commandes de fenêtre d’iPadOS'
  s.description    = 'Mesure la marge que les commandes de fenêtre d’iPadOS 26 imposent au contenu.'
  s.author         = 'Presta Konnect'
  s.homepage       = 'https://prestakonnect.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
