// The iPhone home screen widget with today's sales (docs/decisions.md D30). Every .swift file in this folder is
// compiled into it; `expo prebuild` adds the target to the generated Xcode project. Its entitlements are the
// .entitlements file beside this one.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'MMPosWidget',
  bundleIdentifier: '.widget',
  // Refresh buttons inside widgets exist from iOS 17.
  deploymentTarget: '17.0',
  colors: { $accent: '#00c486', $widgetBackground: '#0a0b0c' }
}
