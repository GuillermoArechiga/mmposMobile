import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, Layers, MapPin, Search, Star, X } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { identityColors, initialsFor } from '@/shared/theme/identity'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { pickableLocations, showsPicker, showsSearch } from '../domain/pickerFilter'
import { favoriteLocation, type LocationSection } from '../domain/sectionLocation'
import { useLocationStore, useSectionLocation } from '../store/useLocationStore'
import type { Location } from '../schemas'

/**
 * Which location the page's numbers belong to. A full-width scope bar (label + current choice, quick ✕ back to all)
 * that opens a sheet: "All locations" first, then each branch with its identity monogram. Hidden when the business
 * has a single location. Each section keeps its own choice; the star saves the one it opens with.
 */
export function LocationPicker({ section }: { section: LocationSection }) {
  const { t } = useTranslation('nav')
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const locations = useLocationStore((s) => s.locations)
  const selectedId = useSectionLocation(section)
  const favorite = useLocationStore((s) => favoriteLocation(s, section))
  const setLocation = useLocationStore((s) => s.setSectionLocation)
  const setFavorite = useLocationStore((s) => s.setFavorite)

  // A main POS works for one location: its own.
  if (isAnsweredHere() || !showsPicker(locations)) return null
  const selected = locations.find((l) => l.id === selectedId) ?? null
  const options = pickableLocations(locations, selectedId, search)
  const activeCount = locations.filter((l) => l.isActive).length
  const choose = (id: string | null) => {
    setLocation(section, id)
    setOpen(false)
    setSearch('')
  }

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('locationFilter')}: ${selected?.name ?? t('allLocations')}`}
        style={({ pressed }) => [styles.bar, selected ? styles.barOn : null, pressed ? styles.pressed : null]}
      >
        {selected ? <Monogram location={selected} /> : <IconTile icon={Layers} />}
        <View style={styles.flex}>
          <Text variant="label">{t('locationLabel')}</Text>
          <Text weight="semibold" numberOfLines={1} tone={selected ? 'primary' : 'default'}>
            {selected?.name ?? t('allLocations')}
          </Text>
        </View>
        {selected ? (
          <Pressable onPress={() => choose(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('clearLocation')} style={styles.clear}>
            <X size={14} color={theme.color.textSecondary} />
          </Pressable>
        ) : null}
        <ChevronDown size={18} color={theme.color.textMuted} />
      </Pressable>

      <SheetModal visible={open} title={t('locationFilter')} onClose={() => { setOpen(false); setSearch('') }}>
        {showsSearch(activeCount) ? <TextField icon={Search} placeholder={t('searchLocations')} value={search} onChangeText={setSearch} autoCorrect={false} /> : null}
        <View style={styles.list}>
          {!search ? (
            <Option favorite={!favorite} onFavorite={() => void setFavorite(section, null)} selected={!selectedId} onPress={() => choose(null)} leading={<IconTile icon={Layers} />} title={t('allLocations')} subtitle={t('locationsCount', { count: activeCount })} />
          ) : null}
          {options.length === 0 ? <EmptyNote>{t('common:none')}</EmptyNote> : null}
          {options.map((l) => (
            <Option
              key={l.id}
              favorite={l.id === favorite}
              onFavorite={() => void setFavorite(section, l.id)}
              selected={l.id === selectedId}
              onPress={() => choose(l.id)}
              leading={<Monogram location={l} />}
              title={l.name}
              subtitle={[l.code, l.city].filter(Boolean).join(' · ') || null}
              dim={!l.isActive}
            />
          ))}
        </View>
        <Text variant="label">{t('favoriteLocationHint')}</Text>
      </SheetModal>
    </>
  )
}

function Option({ favorite, onFavorite, selected, onPress, leading, title, subtitle, dim }: { favorite: boolean; onFavorite: () => void; selected: boolean; onPress: () => void; leading: React.ReactNode; title: string; subtitle?: string | null; dim?: boolean }) {
  const { t } = useTranslation('nav')
  return (
    <View style={styles.optionRow}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} style={({ pressed }) => [styles.option, selected ? styles.optionOn : null, pressed && !selected ? styles.pressed : null, dim ? styles.dim : null]}>
        {leading}
        <View style={styles.flex}>
          <Text weight={selected ? 'semibold' : 'medium'} tone={selected ? 'primary' : 'default'} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {selected ? <Check size={18} color={theme.color.primary} /> : null}
      </Pressable>
      <Pressable onPress={onFavorite} accessibilityRole="button" accessibilityState={{ selected: favorite }} accessibilityLabel={`${title}: ${t(favorite ? 'favoriteLocation' : 'setFavoriteLocation')}`} style={({ pressed }) => [styles.star, pressed ? styles.pressed : null]}>
        <Star size={20} color={favorite ? theme.color.warning : theme.color.textMuted} fill={favorite ? theme.color.warning : 'transparent'} />
      </Pressable>
    </View>
  )
}

function Monogram({ location }: { location: Pick<Location, 'id' | 'name'> }) {
  const c = identityColors(location.id || location.name)
  return (
    <View style={[styles.tile, { backgroundColor: c.soft, borderColor: c.ring }]}>
      <Text variant="caption" weight="bold" style={{ color: c.accent }}>
        {initialsFor(location.name)}
      </Text>
    </View>
  )
}

function IconTile({ icon: Icon }: { icon: typeof MapPin }) {
  return (
    <View style={[styles.tile, styles.iconTile]}>
      <Icon size={16} color={theme.color.textSecondary} />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  bar: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  barOn: { borderColor: withOpacity(theme.color.primary, 0.35), backgroundColor: withOpacity(theme.color.primary, 0.06) },
  pressed: { opacity: 0.85 },
  clear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.pill, backgroundColor: theme.color.page },
  list: { gap: theme.space.xs },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  star: { width: theme.touch.minTarget, height: theme.touch.minTarget, alignItems: 'center', justifyContent: 'center' },
  option: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box },
  optionOn: { backgroundColor: theme.color.primaryTint },
  dim: { opacity: 0.6 },
  tile: { width: 36, height: 36, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', borderWidth: theme.borderWidth },
  iconTile: { borderColor: theme.color.border, backgroundColor: theme.color.page }
})
