import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Minus, Plus, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { MAX_SEATS, nextTableName, NO_AREA } from '../domain/tableList'
import { useWork } from '../hooks/useWork'
import type { MainArea, MainTable } from '../schemas'
import { mainSettingsService } from '../services/mainSettingsService'

const MAX_TABLE_NAME = 40
const MAX_AREA_NAME = 50
const NEW_SEATS = 4

type TableFormProps = {
  table: MainTable | null
  tables: MainTable[]
  areas: MainArea[]
  startArea: string | null
  onSaved: () => void
}

/** A new table is named after the last one ("Table 7"). */
export function TableForm({ table, tables, areas, startArea, onSaved }: TableFormProps) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const [name, setName] = useState(() => table?.name ?? nextTableName(t('tables.prefix'), tables))
  const [seats, setSeats] = useState(table ? (table.seats ?? 1) : NEW_SEATS)
  const [areaId, setAreaId] = useState(table ? table.areaId : startArea)
  const known = areas.some((area) => area.id === areaId) ? areaId : null
  const save = async () => {
    if (
      await run(() =>
        mainSettingsService.saveTable({
          id: table?.id,
          name: name.trim(),
          seats,
          areaId: known
        })
      )
    )
      onSaved()
  }
  return (
    <>
      {failure ? <Alert message={failure} /> : null}
      <TextField label={t('tables.name')} value={name} onChangeText={setName} maxLength={MAX_TABLE_NAME} placeholder={t('tables.editNamePlaceholder')} />
      <View style={styles.seats}>
        <Text weight="medium" style={styles.fill}>
          {t('tables.seats')}
        </Text>
        <IconButton icon={Minus} label={`${t('tables.seats')} -1`} disabled={seats <= 1} onPress={() => setSeats(seats - 1)} />
        <Text variant="money" style={styles.number} accessibilityLiveRegion="polite">
          {String(seats)}
        </Text>
        <IconButton icon={Plus} label={`${t('tables.seats')} +1`} disabled={seats >= MAX_SEATS} onPress={() => setSeats(seats + 1)} />
      </View>
      <SelectField
        label={t('tables.area')}
        value={known ?? NO_AREA}
        options={[{ value: NO_AREA, label: t('tables.uncategorized') }, ...areas.map((area) => ({ value: area.id, label: area.name }))]}
        onChange={(id) => setAreaId(id === NO_AREA ? null : id)}
      />
      <Button label={t(table ? 'common:save' : 'tables.addTable')} loading={busy} disabled={!name.trim()} onPress={() => void save()} />
    </>
  )
}

export function AreaForm({ area, onSaved }: { area: MainArea | null; onSaved: () => void }) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const [name, setName] = useState(area?.name ?? '')
  const write = async (action: () => Promise<unknown>) => {
    if (await run(action)) onSaved()
  }
  return (
    <>
      {failure ? <Alert message={failure} /> : null}
      <TextField label={t('tables.areaName')} value={name} onChangeText={setName} maxLength={MAX_AREA_NAME} placeholder={t('tables.areaNamePlaceholder')} autoFocus={!area} />
      <Button
        label={t(area ? 'common:save' : 'tables.addArea')}
        loading={busy}
        disabled={!name.trim()}
        onPress={() => void write(() => mainSettingsService.saveArea({ id: area?.id, name: name.trim() }))}
      />
      {area ? (
        <Button
          variant="dangerSoft"
          icon={Trash2}
          label={t('tables.deleteArea')}
          disabled={busy}
          onPress={() =>
            confirmAction({
              title: t('tables.deleteArea'),
              body: t('tables.deleteAreaConfirm', { name: area.name }),
              confirmLabel: t('tables.deleteArea'),
              cancelLabel: t('common:cancel'),
              onConfirm: () => void write(() => mainSettingsService.deleteArea(area.id))
            })
          }
        />
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  seats: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md
  },
  number: { minWidth: 32, textAlign: 'center' }
})
