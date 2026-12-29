/**
 * app.json, plus an encrypted SQLite (SQLCipher) in the builds that offer the main POS (D33). The store build does not
 * offer it yet, so it keeps the system's encryption only, which is what its export declaration says.
 */
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_MAIN_POS !== '1') return config
  return { ...config, plugins: config.plugins.map((plugin) => (plugin === 'expo-sqlite' ? ['expo-sqlite', { useSQLCipher: true }] : plugin)) }
}
