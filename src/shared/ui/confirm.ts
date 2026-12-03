import { Alert } from 'react-native'

/** Native confirmation for destructive actions (delete, unlink): the safe choice is always "Cancel". */
export function confirmAction(input: {
  title: string
  body?: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void | Promise<void>
}): void {
  Alert.alert(input.title, input.body, [
    { text: input.cancelLabel, style: 'cancel' },
    { text: input.confirmLabel, style: 'destructive', onPress: () => void input.onConfirm() }
  ])
}
