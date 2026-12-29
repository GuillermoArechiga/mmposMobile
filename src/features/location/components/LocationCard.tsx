import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { CalendarDays, ChevronRight, MapPin, Phone, Power } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { identityColors, initialsFor } from '@/shared/theme/identity'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { cardBody, cardOutside } from '@/shared/ui/splitAccess'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import type { Location } from '../schemas'

/** One branch: identity colour and monogram, code, status, address, phone, created date and an enable/disable action. */
export function LocationCard({ location, here = false, onEdit, onToggle }: { location: Location; /** The one this device sells at. */ here?: boolean; onEdit: () => void; onToggle: () => void }) {
  const { t } = useTranslation('location')
  const format = useFormatters()
  const colors = identityColors(location.id || location.name)
  const place = [location.city, location.state].filter(Boolean).join(', ')
  const address = [location.address, place].filter(Boolean).join(' · ')
  const active = location.isActive

  return (
    <Pressable onPress={onEdit} {...cardOutside} style={[styles.card, active ? null : { opacity: 0.7 }]}>
      <View style={[styles.strip, { backgroundColor: active ? colors.accent : theme.color.border }]} />
      <View style={styles.body}>
        <View style={styles.head} {...cardBody(onEdit, [location.name || '—', location.code, here ? t('main.thisDevice') : null, active ? t('list.active') : t('list.disabled')].filter(Boolean).join(', '))}>
          <View style={[styles.monogram, { backgroundColor: active ? colors.soft : theme.color.page, borderColor: active ? colors.ring : theme.color.border }]}>
            <Text weight="bold" style={{ color: active ? colors.accent : theme.color.textMuted }}>
              {initialsFor(location.name)}
            </Text>
          </View>
          <View style={styles.titles}>
            <Text variant="heading" numberOfLines={1}>
              {location.name || '—'}
            </Text>
            <View style={styles.badges}>
              {location.code ? (
                <Text variant="caption" tone="secondary" style={styles.code}>
                  {location.code}
                </Text>
              ) : (
                <Text variant="caption" tone="subtle">
                  {t('list.noCode')}
                </Text>
              )}
              {here ? <Badge label={t('main.thisDevice')} tone="primary" /> : null}
              <Badge label={active ? t('list.active') : t('list.disabled')} tone={active ? 'success' : 'neutral'} />
            </View>
          </View>
          <ChevronRight size={16} color={theme.color.textFaint} />
        </View>

        <View style={styles.meta}>
          {address ? <MetaLine icon={MapPin} text={address} /> : null}
          {location.phone ? <MetaLine icon={Phone} text={location.phone} /> : null}
          <MetaLine icon={CalendarDays} text={t('list.createdOn', { date: format.dateTime(location.createdAt) })} />
        </View>

        <View style={styles.actions}>
          <Pressable onPress={onToggle} accessibilityRole="button" style={styles.toggle}>
            <Power size={13} color={toneColors(active ? 'error' : 'success').fg} />
            <Text variant="caption" weight="semibold" style={{ color: toneColors(active ? 'error' : 'success').fg }}>
              {active ? t('list.disable') : t('list.enable')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  )
}

function MetaLine({ icon: Icon, text }: { icon: typeof MapPin; text: string }) {
  return (
    <View style={styles.metaLine}>
      <Icon size={12} color={theme.color.textMuted} />
      <Text variant="caption" tone="muted" numberOfLines={1} style={styles.flex}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  strip: { height: 6 },
  body: { padding: theme.cardPadding, gap: theme.space.lg },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  monogram: { width: 52, height: 52, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, alignItems: 'center', justifyContent: 'center' },
  titles: { flex: 1, gap: theme.space.xs },
  badges: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, flexWrap: 'wrap' },
  code: { paddingHorizontal: theme.space.sm, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  meta: { gap: theme.space.sm },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  toggle: { minHeight: theme.touch.minTarget - 8, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.md }
})
