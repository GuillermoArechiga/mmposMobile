import { StyleSheet, Switch, View } from 'react-native'
import { ChevronDown, ChevronUp, Pencil, Users } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import type { MainArea, MainTable } from '../schemas'

type LineProps = {
  index: number
  /** How many can be arranged. */ count: number
  busy: boolean
  onEdit: () => void
  onMove: (delta: -1 | 1) => void
}

function Arrows({ name, index, count, busy, onMove }: Pick<LineProps, 'index' | 'count' | 'busy' | 'onMove'> & { name: string }) {
  const { t } = useTranslation('mainAdmin')
  return (
    <>
      <IconButton icon={ChevronUp} label={`${t('tables.moveEarlier')}: ${name}`} disabled={busy || index === 0} onPress={() => onMove(-1)} />
      <IconButton icon={ChevronDown} label={`${t('tables.moveLater')}: ${name}`} disabled={busy || index >= count - 1} onPress={() => onMove(1)} />
    </>
  )
}

/** One table: its place, its name and seats, arrows to move it, and whether the POS shows it. */
export function TableLine({ table, index, count, busy, onEdit, onMove, onShow }: LineProps & { table: MainTable; onShow: (on: boolean) => void }) {
  const { t } = useTranslation('mainAdmin')
  const { isCompact } = useWindowClass()
  const on = table.isActive
  return (
    <View style={[styles.line, isCompact ? styles.lineCompact : null]}>
      <View style={[styles.about, isCompact ? styles.aboutCompact : null]}>
        <Text variant="label" weight="bold" style={styles.place}>
          {on ? String(index + 1) : '–'}
        </Text>
        <Text weight="semibold" numberOfLines={1} tone={on ? 'default' : 'muted'} style={[styles.name, on ? null : styles.off]}>
          {table.name}
        </Text>
        <Users size={13} color={theme.color.textMuted} />
        <Text variant="label" accessibilityLabel={`${t('tables.seats')}: ${table.seats ?? 1}`}>
          {String(table.seats ?? 1)}
        </Text>
      </View>
      <View style={styles.actions}>
        {on ? <Arrows name={table.name} index={index} count={count} busy={busy} onMove={onMove} /> : null}
        <IconButton icon={Pencil} label={`${t('common:edit')}: ${table.name}`} onPress={onEdit} />
        <Switch
          value={on}
          onValueChange={onShow}
          disabled={busy}
          accessibilityLabel={`${t('tables.showOnPos')}: ${table.name}`}
          trackColor={{ false: theme.color.neutral, true: theme.color.primary }}
          thumbColor={theme.color.on.primary}
        />
      </View>
    </View>
  )
}

export function AreaLine({ area, tables, index, count, busy, onEdit, onMove }: LineProps & { area: MainArea; tables: number }) {
  const { t } = useTranslation('mainAdmin')
  return (
    <View style={styles.line}>
      <View style={styles.about}>
        <Text variant="label" weight="bold" style={styles.place}>
          {String(index + 1)}
        </Text>
        <View style={styles.name}>
          <Text weight="semibold">{area.name}</Text>
          <Text variant="label">{t('tables.tablesCount', { count: tables })}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Arrows name={area.name} index={index} count={count} busy={busy} onMove={onMove} />
        <IconButton icon={Pencil} label={`${t('common:edit')}: ${area.name}`} onPress={onEdit} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  line: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingVertical: theme.space.md,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  // A phone is too narrow for the name and four buttons: they go under it.
  lineCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: theme.space.sm
  },
  about: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm
  },
  aboutCompact: { flex: 0 },
  place: { width: 24, textAlign: 'center' },
  name: { flexShrink: 1 },
  off: { textDecorationLine: 'line-through' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: theme.space.md
  }
})
