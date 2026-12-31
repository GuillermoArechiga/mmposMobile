import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChevronLeft, ChevronRight, Minus, Plus, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { MAX_SEATS, nextTableName, NO_AREA } from '../domain/tableList'
import { useErrorText } from '@/shared/hooks/useErrorText'
import { useWork } from '@/shared/hooks/useWork'
import type { MainArea, MainTable } from '../schemas'
import { mainSettingsService } from '../services/mainSettingsService'

const MAX_TABLE_NAME = 40
const MAX_AREA_NAME = 50
const NEW_SEATS = 4

type TableValues = { name: string; seats: number; areaId: string | null }
type NewTableProps = { tables: MainTable[]; areas: MainArea[]; startArea: string | null; onClose: () => void; /** Reads the list again. */ onSaved: () => Promise<unknown> }

/** Named after the last one ("Table 7"); saved with its button. */
export function NewTableForm({ tables, areas, startArea, onClose, onSaved }: NewTableProps) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const [values, setValues] = useState<TableValues>(() => ({ name: nextTableName(t('tables.prefix'), tables), seats: NEW_SEATS, areaId: startArea }))
  const save = async () => {
    if (!(await run(() => mainSettingsService.saveTable({ ...values, name: values.name.trim() })))) return
    onClose()
    await onSaved()
  }
  return (
    <>
      {failure ? <Alert message={failure} /> : null}
      <TableFields values={values} areas={areas} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      <View style={styles.bar}>
        <Button variant="ghost" block={false} label={t('common:cancel')} disabled={busy} onPress={onClose} />
        <Button block={false} label={t('tables.addTable')} loading={busy} disabled={!values.name.trim()} onPress={() => void save()} />
      </View>
    </>
  )
}

/** Saves by itself. */
export function EditTableForm({ table, areas, onClose, onSaved }: Omit<NewTableProps, 'tables' | 'startArea'> & { table: MainTable }) {
  const { t } = useTranslation('mainAdmin')
  const errorText = useErrorText()
  const [values, setValues] = useState<TableValues>(() => ({
    name: table.name,
    seats: table.seats ?? 1,
    // Its area may have been deleted.
    areaId: areas.some((area) => area.id === table.areaId) ? table.areaId : null
  }))
  const { saving, invalid, error } = useAutoSave({
    data: values,
    validate: (v) => v.name.trim() !== '',
    onSave: async (v) => {
      await mainSettingsService.saveTable({ ...v, id: table.id, name: v.name.trim() })
      await onSaved()
    }
  })
  return (
    <>
      <TableFields values={values} areas={areas} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      <View style={styles.bar}>
        <View style={styles.fill}>
          <AutoSaveStatus saving={saving} invalid={invalid} error={error ? errorText(error) : null} />
        </View>
        <Button variant="ghost" block={false} label={t('common:close')} onPress={onClose} />
      </View>
    </>
  )
}

function TableFields({ values: { name, seats, areaId }, areas, onChange }: { values: TableValues; areas: MainArea[]; onChange: (patch: Partial<TableValues>) => void }) {
  const { t } = useTranslation('mainAdmin')
  return (
    <>
      <TextField label={t('tables.name')} value={name} onChangeText={(next) => onChange({ name: next })} maxLength={MAX_TABLE_NAME} placeholder={t('tables.editNamePlaceholder')} />
      <View style={styles.seats}>
        <Text weight="medium" style={styles.fill}>
          {t('tables.seats')}
        </Text>
        <IconButton icon={Minus} label={`${t('tables.seats')} -1`} disabled={seats <= 1} onPress={() => onChange({ seats: seats - 1 })} />
        <Text variant="money" style={styles.number} accessibilityLiveRegion="polite">
          {String(seats)}
        </Text>
        <IconButton icon={Plus} label={`${t('tables.seats')} +1`} disabled={seats >= MAX_SEATS} onPress={() => onChange({ seats: seats + 1 })} />
      </View>
      <SelectField
        label={t('tables.area')}
        value={areaId ?? NO_AREA}
        options={[{ value: NO_AREA, label: t('tables.uncategorized') }, ...areas.map((area) => ({ value: area.id, label: area.name }))]}
        onChange={(id) => onChange({ areaId: id === NO_AREA ? null : id })}
      />
    </>
  )
}

type AreaFormProps = {
  area: MainArea | null
  /** Its place among the areas, from 1. */
  position: number
  total: number
  moving: boolean
  /** One place back (-1) or forward (1), saved right away. */
  onMove: (delta: -1 | 1) => void
  onClose: () => void
  onSaved: () => Promise<unknown>
}

export function AreaForm({ area, position, total, moving, onMove, onClose, onSaved }: AreaFormProps) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const [name, setName] = useState(area?.name ?? '')
  const write = async (action: () => Promise<unknown>) => {
    if (!(await run(action))) return
    onClose()
    await onSaved()
  }
  return (
    <>
      {failure ? <Alert message={failure} /> : null}
      <TextField label={t('tables.areaName')} value={name} onChangeText={setName} maxLength={MAX_AREA_NAME} placeholder={t('tables.areaNamePlaceholder')} autoFocus={!area} />
      {area ? (
        <View style={styles.seats}>
          <Text weight="medium" style={styles.fill}>
            {t('tables.areaOrder')}
          </Text>
          <IconButton icon={ChevronLeft} label={t('tables.moveEarlier')} disabled={moving || position <= 1} onPress={() => onMove(-1)} />
          <Text accessibilityLiveRegion="polite">{t('tables.orderOf', { position, total })}</Text>
          <IconButton icon={ChevronRight} label={t('tables.moveLater')} disabled={moving || position >= total} onPress={() => onMove(1)} />
        </View>
      ) : null}
      <View style={styles.bar}>
        <Button variant="ghost" block={false} label={t('common:cancel')} disabled={busy} onPress={onClose} />
        <Button
          block={false}
          label={t(area ? 'common:save' : 'tables.addArea')}
          loading={busy}
          disabled={!name.trim()}
          onPress={() => void write(() => mainSettingsService.saveArea({ id: area?.id, name: name.trim() }))}
        />
      </View>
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
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: theme.space.md },
  seats: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md
  },
  number: { minWidth: 32, textAlign: 'center' }
})
