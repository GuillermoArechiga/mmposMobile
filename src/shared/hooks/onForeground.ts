import { AppState } from 'react-native'

/** Runs it every time the app comes back to the front. Returns how to stop, for an effect to give back. */
export function onForeground(run: () => void): () => void {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') run()
  })
  return () => subscription.remove()
}
