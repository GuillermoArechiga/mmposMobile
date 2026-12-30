import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChefHat, Network, Printer as PrinterIcon, Receipt, Search, StickyNote, Tag, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { FormSection } from '@/features/user/components/UserFormParts'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { PAPER_WIDTHS, parsePrinterAddress } from '../domain/printerAddress'
import { printerInput, printerProblems, printerValues, type PrinterProblems, type PrinterValues } from '../domain/printerForm'
import { useErrorText, useWork } from '../hooks/useWork'
import type { Printer, PrinterType } from '../schemas'
import { printerService } from '../services/printerService'
import { OptionCard } from './OptionCard'

const TYPES: readonly { value: PrinterType; icon: LucideIcon }[] = [
  { value: 'receipt', icon: Receipt },
  { value: 'kitchen', icon: ChefHat },
  { value: 'label', icon: Tag }
]
const PLACES = ['frontCounter', 'kitchen', 'bar', 'terrace', 'driveThru', 'office'] as const
const COPIES = ['1', '2', '3', '4', '5'] as const
const FIELD_WIDTH = 220

/** The desktop's printer form, for the network printers a phone can reach. */
export function PrinterForm({ printer, onClose }: { printer: Printer | null; onClose: () => void }) {
  return printer ? <EditPrinter printer={printer} onClose={onClose} /> : <AddPrinter onClose={onClose} />
}

/** Saved with its button, all at once. What is missing is said after the first try. */
function AddPrinter({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('printer')
  const [values, setValues] = useState(() => printerValues(null))
  const [tried, setTried] = useState(false)
  const { busy, failure, run } = useWork()
  const problems = printerProblems(values)
  const save = async () => {
    setTried(true)
    const input = printerInput(values)
    if (input && (await run(() => printerService.save(input)))) onClose()
  }
  return (
    <Card style={styles.card}>
      <Fields values={values} problems={tried ? problems : {}} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      {failure ? <Alert message={failure} /> : null}
      <View style={styles.bar}>
        <Button variant="ghost" block={false} label={t('common:cancel')} onPress={onClose} disabled={busy} />
        <Button block={false} label={t('addPrinter')} onPress={() => void save()} loading={busy} />
      </View>
    </Card>
  )
}

/** Saves by itself; an incomplete address or name is not saved. */
function EditPrinter({ printer, onClose }: { printer: Printer; onClose: () => void }) {
  const { t } = useTranslation('printer')
  const errorText = useErrorText()
  const [values, setValues] = useState(() => printerValues(printer))
  const { saving, invalid, error } = useAutoSave({
    data: values,
    validate: (v) => printerInput(v) !== null,
    onSave: async (v) => {
      const input = printerInput(v)
      if (input) await printerService.save({ ...input, id: printer.id })
    }
  })
  return (
    <Card style={styles.card}>
      <Fields values={values} problems={printerProblems(values)} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      <View style={styles.bar}>
        <View style={styles.flex}>
          <AutoSaveStatus saving={saving} invalid={invalid} error={error ? errorText(error) : null} />
        </View>
        <Button variant="ghost" block={false} label={t('common:close')} onPress={onClose} />
      </View>
    </Card>
  )
}

type FieldsProps = { values: PrinterValues; problems: PrinterProblems; onChange: (patch: Partial<PrinterValues>) => void }

function Fields({ values, problems, onChange }: FieldsProps) {
  const { t } = useTranslation('printer')
  const wide = !useWindowClass().isCompact
  const { name, station, type } = values
  return (
    <>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <PrinterIcon size={24} color={theme.color.primary} />
        </View>
        <View style={styles.heroText}>
          <Text variant="heading" tone={name ? undefined : 'muted'} numberOfLines={1}>
            {name || t('newPrinter')}
          </Text>
          <Badge label={`${t(`types.${type}`)} · ${values.paperWidth} mm`} />
        </View>
      </View>

      <FormSection wide={wide} icon={Receipt} title={t('whatPrints')} description={t('whatPrintsHint')}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('whatPrints')} style={styles.options}>
          {TYPES.map(({ value, icon }) => (
            <OptionCard key={value} icon={icon} title={t(`types.${value}`)} body={t(`typeHints.${value}`)} selected={type === value} onPress={() => onChange({ type: value })} />
          ))}
        </View>
        <SwitchRow label={t('setDefault')} hint={t('setDefaultHint')} value={values.isDefault} onChange={(isDefault) => onChange({ isDefault })} />
      </FormSection>

      <FormSection wide={wide} icon={Network} title={t('connection')} description={t('phoneOnly')}>
        <Connection address={values.address} problem={problems.address} onChange={(address) => onChange({ address })} />
      </FormSection>

      <FormSection wide={wide} icon={Tag} title={t('nameAndPlace')} description={t('nameAndPlaceHint')}>
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          <TextField label={`${t('name')} *`} placeholder={t('namePlaceholder')} value={name} onChangeText={(next) => onChange({ name: next })} maxLength={60} error={problems.name ? t(problems.name) : null} />
          <TextField label={t('station')} placeholder={t('stationPlaceholder')} value={station} onChangeText={(next) => onChange({ station: next })} maxLength={40} />
        </ResponsiveGrid>
        <View style={styles.chips}>
          {PLACES.map((key) => {
            const place = t(`stations.${key}`)
            const chosen = station === place
            return <Chip key={key} label={place} selected={chosen} onPress={() => onChange({ station: chosen ? '' : place })} />
          })}
        </View>
        <Text variant="caption" tone="muted">
          {t('stationHint')}
        </Text>
      </FormSection>

      <FormSection wide={wide} icon={StickyNote} title={t('paper')} description={t('paperHint')}>
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          <View style={styles.group}>
            <Text variant="caption" weight="medium">
              {t('paperWidth')}
            </Text>
            <SegmentedControl options={PAPER_WIDTHS.map((mm) => ({ value: String(mm), label: `${mm} mm` }))} value={values.paperWidth} onChange={(paperWidth) => onChange({ paperWidth })} />
          </View>
          <View style={styles.group}>
            <Text variant="caption" weight="medium">
              {t('copies')}
            </Text>
            <SegmentedControl options={COPIES.map((value) => ({ value: value as string, label: value }))} value={values.copies} onChange={(copies) => onChange({ copies })} />
          </View>
        </ResponsiveGrid>
      </FormSection>
    </>
  )
}

type Notice = { kind: 'error' | 'success' | 'info'; message: string }

/** Its address, typed or found on the network, and a test with it, saved or not. */
function Connection({ address, problem, onChange }: { address: string; problem?: 'addressInvalid'; onChange: (address: string) => void }) {
  const { t } = useTranslation('printer')
  const [found, setFound] = useState<string[]>([])
  const [work, setWork] = useState<'search' | 'test' | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const at = parsePrinterAddress(address)

  const change = (next: string) => {
    setNotice(null)
    onChange(next)
  }
  async function run(kind: 'search' | 'test', action: () => Promise<Notice | null>, failed: string) {
    setWork(kind)
    setNotice(null)
    try {
      setNotice(await action())
    } catch {
      setNotice({ kind: 'error', message: failed })
    } finally {
      setWork(null)
    }
  }
  const search = () =>
    run(
      'search',
      async () => {
        const answered = await printerService.search()
        setFound(answered ?? [])
        if (answered?.length === 1) onChange(answered[0])
        return answered?.length ? null : { kind: 'info', message: t(answered ? 'mainPos:printers.noneFound' : 'mainPos:printers.noNetwork') }
      },
      t('mainPos:printers.noneFound')
    )
  const test = () =>
    run(
      'test',
      async () => {
        if (at) await printerService.test(at, [t('mainPos:printers.testTitle'), address.trim(), t('mainPos:printers.testAccents')])
        return { kind: 'success', message: t('mainPos:printers.testSent') }
      },
      t('testFailed')
    )

  return (
    <>
      <TextField
        label={t('mainPos:printers.address')}
        hint={t('mainPos:printers.addressHint')}
        value={address}
        onChangeText={change}
        placeholder="192.168.1.50"
        keyboardType="numbers-and-punctuation"
        autoCapitalize="none"
        autoCorrect={false}
        error={problem ? t('mainPos:printers.addressInvalid') : null}
      />
      {found.length > 1 ? (
        <View style={styles.chips}>
          {found.map((one) => (
            <Chip key={one} label={one} selected={one === address} onPress={() => change(one)} />
          ))}
        </View>
      ) : null}
      <ResponsiveGrid minItem={140} max={2}>
        <Button variant="outline" icon={Search} label={t(work === 'search' ? 'mainPos:printers.searching' : 'mainPos:printers.search')} loading={work === 'search'} disabled={work !== null} onPress={() => void search()} />
        <Button variant="outline" icon={PrinterIcon} label={t('mainPos:printers.test')} loading={work === 'test'} disabled={work !== null || !at} onPress={() => void test()} />
      </ResponsiveGrid>
      {notice ? <Alert kind={notice.kind} message={notice.message} /> : null}
    </>
  )
}

const styles = StyleSheet.create({
  card: { gap: theme.space.xl, borderRadius: theme.radius.hero },
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg, padding: theme.space.lg, borderRadius: theme.radius.card, backgroundColor: theme.color.primaryTint },
  heroIcon: { width: 56, height: 56, borderRadius: theme.radius.hero, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: withOpacity(theme.color.primary, 0.4), backgroundColor: withOpacity(theme.color.primary, 0.15) },
  heroText: { flex: 1, minWidth: 0, gap: theme.space.xs, alignItems: 'flex-start' },
  options: { gap: theme.space.sm },
  group: { gap: theme.space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: theme.space.md }
})
