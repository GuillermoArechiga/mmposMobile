import { useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, MapPin } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Row } from '@/shared/ui/Row'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { useLocationStore } from '../store/useLocationStore'

/**
 * The web's LocationPicker: shows which location the numbers belong to and switches it. Hidden when
 * there are no locations. `allowAll=false` drops "All locations" for screens that act on one location.
 */
export function LocationPicker({ allowAll = true }: { allowAll?: boolean }) {
  const { t } = useTranslation('nav')
  const [open, setOpen] = useState(false)
  const locations = useLocationStore((s) => s.locations)
  const selectedId = useLocationStore((s) => s.selectedLocationId)
  const select = useLocationStore((s) => s.setSelectedLocationId)

  if (locations.length === 0) return null
  const selected = locations.find((l) => l.id === selectedId)
  const label = selected?.name ?? (allowAll ? t('allLocations') : t('selectLocation'))

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('locationFilter')}
        style={[styles.button, selected ? { borderColor: theme.color.primary } : null]}
      >
        <MapPin size={14} color={theme.color.textSecondary} />
        <Text variant="caption" weight="medium" numberOfLines={1} style={styles.label}>
          {label}
        </Text>
        <ChevronDown size={14} color={theme.color.textSecondary} />
      </Pressable>
      <SheetModal visible={open} title={t('locationFilter')} onClose={() => setOpen(false)}>
        {allowAll ? (
          <Row
            title={t('allLocations')}
            chevron={false}
            right={!selectedId ? <Check size={18} color={theme.color.primary} /> : undefined}
            onPress={() => {
              select(null)
              setOpen(false)
            }}
          />
        ) : null}
        {locations
          .filter((l) => l.isActive || l.id === selectedId)
          .map((location) => (
            <Row
              key={location.id}
              title={location.name}
              chevron={false}
              right={location.id === selectedId ? <Check size={18} color={theme.color.primary} /> : undefined}
              onPress={() => {
                select(location.id)
                setOpen(false)
              }}
            />
          ))}
      </SheetModal>
    </>
  )
}

const styles = StyleSheet.create({
  button: {
    minHeight: theme.touch.minTarget,
    maxWidth: 190,
    paddingHorizontal: theme.space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.neutral
  },
  label: { flexShrink: 1 }
})
