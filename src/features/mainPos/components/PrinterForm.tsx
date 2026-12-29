import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Search } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Row } from '@/shared/ui/Row'
import { SelectField } from '@/shared/ui/SelectField'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { PAPER_WIDTHS, parsePrinterAddress, printerAddressText, type PrinterAddress } from '../domain/printerAddress'
import { useErrorText } from '../hooks/useWork'
import type { Printer, PrinterType } from '../schemas'
import { printerService } from '../services/printerService'

const TYPES: readonly PrinterType[] = ['receipt', 'kitchen', 'label']
const STATIONS = ['frontCounter', 'bar', 'kitchen', 'kitchen1', 'kitchen2', 'expo', 'driveThru', 'terrace', 'office'] as const
const COPIES = ['1', '2', '3', '4', '5'] as const
const FIELD_WIDTH = 220

type Work = 'search' | 'test' | 'save'
type Notice = { kind: 'error' | 'success' | 'info'; message: string }

/** The desktop's printer form (PrinterAdd, PrinterEdit), for the network printers a phone can reach. */
export function PrinterForm({ printer, onClose }: { printer: Printer | null; onClose: () => void }) {
  const { t } = useTranslation('printer')
  const errorText = useErrorText()
  const [name, setName] = useState(printer?.name ?? '')
  const [station, setStation] = useState(printer?.station ?? '')
  const [type, setType] = useState<PrinterType>(printer?.type ?? 'receipt')
  const [address, setAddress] = useState(printer?.address ? printerAddressText({ address: printer.address, port: printer.port }) : '')
  const [paper, setPaper] = useState(String(printer?.paperWidth ?? PAPER_WIDTHS[0]))
  const [copies, setCopies] = useState(String(printer?.copies ?? 1))
  const [isDefault, setIsDefault] = useState(printer?.isDefault ?? false)
  const [found, setFound] = useState<string[] | null>(null)
  const [invalid, setInvalid] = useState({ name: false, address: false })
  const [work, setWork] = useState<Work | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  const changeAddress = (next: string) => {
    setAddress(next)
    setInvalid((was) => ({ ...was, address: false }))
    setNotice(null)
  }
  async function run(kind: Work, action: () => Promise<void>) {
    setWork(kind)
    setNotice(null)
    try {
      await action()
    } catch (err) {
      setNotice({ kind: 'error', message: errorText(err) })
    } finally {
      setWork(null)
    }
  }
  const search = () =>
    run('search', async () => {
      const answered = await printerService.search()
      setFound(answered)
      if (answered?.length === 1) changeAddress(answered[0])
      if (!answered?.length) setNotice({ kind: 'info', message: t(answered ? 'mainPos:printers.noneFound' : 'mainPos:printers.noNetwork') })
    })
  const test = () => {
    const at = parsePrinterAddress(address)
    setInvalid((was) => ({ ...was, address: !at }))
    if (!at) return
    void run('test', async () => {
      await printerService.test(at, [t('mainPos:printers.testTitle'), printerAddressText(at), t('mainPos:printers.testAccents')])
      setNotice({ kind: 'success', message: t('mainPos:printers.testSent') })
    })
  }
  const save = () => {
    const at: PrinterAddress | null = parsePrinterAddress(address)
    setInvalid({ name: !name.trim(), address: !at })
    if (!at || !name.trim()) return
    void run('save', async () => {
      await printerService.save({ id: printer?.id, name: name.trim(), station: station.trim(), type, ...at, paperWidth: Number(paper), copies: Number(copies), isDefault })
      onClose()
    })
  }

  return (
    <Card style={styles.card}>
      <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
        <TextField
          label={t('name')}
          placeholder={t('namePlaceholder')}
          value={name}
          onChangeText={(next) => {
            setName(next)
            setInvalid((was) => ({ ...was, name: false }))
          }}
          maxLength={60}
          error={invalid.name ? t('nameRequired') : null}
        />
        <SelectField label={t('type')} value={type} options={TYPES.map((value) => ({ value, label: t(value) }))} onChange={setType} />
      </ResponsiveGrid>
      <View style={styles.group}>
        <TextField label={t('station')} placeholder={t('stationPlaceholder')} value={station} onChangeText={setStation} maxLength={40} />
        <View style={styles.chips}>
          {STATIONS.map((key) => {
            const label = t(`stations.${key}`)
            return <Chip key={key} label={label} selected={station === label} onPress={() => setStation(label)} />
          })}
        </View>
      </View>

      <View style={styles.group}>
        <Text weight="semibold">{t('networkLan')}</Text>
        <TextField
          label={t('mainPos:printers.address')}
          hint={t('mainPos:printers.addressHint')}
          value={address}
          onChangeText={changeAddress}
          placeholder="192.168.1.50"
          keyboardType="numbers-and-punctuation"
          autoCapitalize="none"
          autoCorrect={false}
          error={invalid.address ? t('mainPos:printers.addressInvalid') : null}
        />
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2}>
          <Button variant="outline" icon={Search} label={t(work === 'search' ? 'mainPos:printers.searching' : 'mainPos:printers.search')} loading={work === 'search'} disabled={work !== null} onPress={() => void search()} />
          <Button variant="outline" label={t('mainPos:printers.test')} loading={work === 'test'} disabled={work !== null} onPress={test} />
        </ResponsiveGrid>
        {found?.length ? (
          <View>
            {found.map((one) => (
              <Row key={one} title={one} onPress={() => changeAddress(one)} />
            ))}
          </View>
        ) : null}
        <Text variant="caption" tone="muted">
          {t('phoneOnly')}
        </Text>
      </View>

      <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
        <SelectField label={t('paperWidth')} value={paper} options={PAPER_WIDTHS.map((mm) => ({ value: String(mm), label: `${mm} mm` }))} onChange={setPaper} />
        <SelectField label={t('copies')} value={copies} options={COPIES.map((value) => ({ value: value as string, label: value }))} onChange={setCopies} />
      </ResponsiveGrid>
      <SwitchRow label={t('setDefault')} value={isDefault} onChange={setIsDefault} />

      {notice ? <Alert kind={notice.kind} message={notice.message} /> : null}
      <View style={styles.bar}>
        <Button variant="ghost" block={false} label={t('common:cancel')} onPress={onClose} disabled={work !== null} />
        <Button block={false} label={t('common:save')} onPress={save} loading={work === 'save'} disabled={work !== null} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: theme.space.xl, borderRadius: theme.radius.hero },
  group: { gap: theme.space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  bar: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.space.md }
})
