// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config')
const expoConfig = require('eslint-config-expo/flat')

// Text on screen goes through i18n. These catch words written straight into a
// component; brand names and units are the only ones let through.
const WORDS =
  '/^(?!\\s*(mm|POS|kg\\)?|\\d+ mm|mmPOS( [·—] mmpos\\.cc)?|mmpos\\.cc)\\s*$)[\\s\\S]*[A-Za-z]{2}/'
const i18nOnly = {
  'no-restricted-syntax': [
    'error',
    {
      selector: `JSXText[value=${WORDS}]`,
      message: 'Translate this text: use t() and add it to both the en and es catalogs.'
    },
    {
      selector: `JSXAttribute[name.name=/^(title|placeholder|alt|aria-label|accessibilityLabel|accessibilityHint)$/] > Literal[value=${WORDS}]`,
      message: 'Translate this attribute: use t() and add it to both the en and es catalogs.'
    }
  ]
}

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'design/*', '.expo/*', 'src/engine/desktop/*']
  },
  {
    files: ['src/**/*.tsx'],
    rules: i18nOnly
  }
])
