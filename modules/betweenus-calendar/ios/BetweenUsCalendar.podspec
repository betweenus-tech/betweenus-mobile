Pod::Spec.new do |s|
  s.name = 'BetweenUsCalendar'
  s.version = '1.0.0'
  s.summary = 'BetweenUs single-day calendar field'
  s.homepage = 'https://github.com/betweenus-tech/betweenus-mobile'
  s.license = { :type => 'Proprietary' }
  s.author = 'BetweenUs'
  s.source = { :git => 'https://github.com/betweenus-tech/betweenus-mobile.git' }
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
