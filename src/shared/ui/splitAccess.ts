/**
 * A tappable card with buttons inside. Screen readers take a pressable as one element and never reach what is in it, so
 * the card steps aside for them (`cardOutside`) and the part that describes it becomes its button (`cardBody`). Touches
 * work as before: the whole card is still tappable.
 */
export const cardOutside = { accessible: false, focusable: false } as const

export const cardBody = (onPress: (() => void) | undefined, label?: string) =>
  ({
    accessible: true,
    accessibilityLabel: label,
    ...(onPress
      ? {
          accessibilityRole: 'button',
          accessibilityActions: [{ name: 'activate' }],
          onAccessibilityAction: () => onPress()
        }
      : {})
  }) as const
