import { useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Check } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { Row } from '@/shared/ui/Row'
import { SheetModal } from '@/shared/ui/SheetModal'
import { useBusinessStore } from '../store/useBusinessStore'

/** Header button that switches the location every manager screen looks at. Hidden for single-location businesses. */
export function LocationSwitcher() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const locations = useBusinessStore((s) => s.locations)
  const locationId = useBusinessStore((s) => s.locationId)
  const selectLocation = useBusinessStore((s) => s.selectLocation)

  if (locations.length < 2) return null

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('common:location')}
        style={styles.button}
      >
        <Text variant="caption" weight="semibold">
          {t('common:location')}
        </Text>
        <ChevronDown size={16} color={theme.color.textSecondary} />
      </Pressable>
      <SheetModal visible={open} title={t('common:location')} onClose={() => setOpen(false)}>
        {locations.map((location) => (
          <Row
            key={location.id}
            title={location.name}
            right={location.id === locationId ? <Check size={18} color={theme.color.primary} /> : undefined}
            onPress={() => {
              void selectLocation(location.id)
              setOpen(false)
            }}
            chevron={false}
          />
        ))}
      </SheetModal>
    </>
  )
}

const styles = StyleSheet.create({
  button: {
    minHeight: theme.touch.minTarget,
    paddingHorizontal: theme.space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.xs,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.neutral
  }
})
