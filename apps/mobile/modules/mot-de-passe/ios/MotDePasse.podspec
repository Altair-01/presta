Pod::Spec.new do |s|
  s.name           = 'MotDePasse'
  s.version        = '1.0.0'
  s.summary        = 'Mot de passe affiché puis masqué : la saisie ne se perd pas'
  s.description    = 'Réinsère le texte d’un champ React Native qui repasse en masqué pendant la saisie, pour qu’iOS ne le vide pas à la frappe suivante.'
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
