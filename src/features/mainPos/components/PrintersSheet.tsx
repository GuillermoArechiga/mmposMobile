import { useState } from 'react'
import { View } from 'react-native'
import { Search } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { Row } from '@/shared/ui/Row'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SheetModal } from '@/shared/ui/SheetModal'
import { LinesSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { PAPER_WIDTHS, parsePrinterAddress, printerAddressText } from '../domain/printerAddress'
import type { Printer, PrinterType } from '../schemas'
import { printerService } from '../services/printerService'

/** The network printers of this main: one for receipts and bills and, in a restaurant, one for the kitchen. */
export function PrintersSheet({ visible, restaurant, onClose }: { visible: boolean; restaurant: boolean; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  return (
    <SheetModal visible={visible} title={t('printers.title')} onClose={onClose}>
      {visible ? <PrintersBody types={restaurant ? ['receipt', 'kitchen'] : ['receipt']} /> : null}
    </SheetModal>
  )
}

function useErrorText() {
  const { t } = useTranslation('mainPos')
  return (error: AppError) => serverText(error.serverMessage) ?? t(userMessageKey(error))
}

function PrintersBody({ types }: { types: PrinterType[] }) {
  const { t } = useTranslation('mainPos')
  const errorText = useErrorText()
  const [editing, setEditing] = useState<PrinterType | null>(null)
  const printers = useLiveQuery<Printer[]>({ cacheKey: queryKey('main', 'printers', {}), fetcher: printerService.list })
  const { data } = printers
  if (!data) return printers.error ? <Alert message={errorText(printers.error)} /> : <LinesSkeleton label={t('printers.title')} />

  const of = (type: PrinterType) => data.find((printer) => printer.type === type)
  if (editing) {
    const done = async () => {
      await printers.refetch()
      setEditing(null)
    }
    return <PrinterForm type={editing} saved={of(editing)} onDone={done} onBack={() => setEditing(null)} />
  }
  return types.map((type) => {
    const printer = of(type)
    return (
      <Row
        key={type}
        title={t(`printers.${type}`)}
        subtitle={printer ? t('printers.summary', { address: printerAddressText(printer), paper: printer.paperWidth }) : t('printers.notSet')}
        onPress={() => setEditing(type)}
      />
    )
  })
}

type Work = 'search' | 'test' | 'save'
const PAPERS = PAPER_WIDTHS.map(String)

function PrinterForm({ type, saved, onDone, onBack }: { type: PrinterType; saved?: Printer; onDone: () => Promise<void>; onBack: () => void }) {
  const { t } = useTranslation('mainPos')
  const errorText = useErrorText()
  const [text, setText] = useState(saved ? printerAddressText(saved) : '')
  const [paper, setPaper] = useState(String(saved?.paperWidth ?? PAPER_WIDTHS[0]))
  const [found, setFound] = useState<string[] | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [work, setWork] = useState<Work | null>(null)
  const [notice, setNotice] = useState<{ kind: 'error' | 'success' | 'info'; message: string } | null>(null)

  const change = (next: string) => {
    setText(next)
    setInvalid(false)
    setNotice(null)
  }
  async function run(kind: Work, action: () => Promise<void>) {
    setWork(kind)
    setNotice(null)
    try {
      await action()
    } catch (err) {
      setNotice({ kind: 'error', message: errorText(toAppError(err)) })
    } finally {
      setWork(null)
    }
  }
  const search = () =>
    run('search', async () => {
      const answered = await printerService.search()
      setFound(answered)
      if (answered?.length === 1) change(answered[0])
      if (!answered?.length) setNotice({ kind: 'info', message: t(answered ? 'printers.noneFound' : 'printers.noNetwork') })
    })
  const withAddress = (kind: Work, action: (at: NonNullable<ReturnType<typeof parsePrinterAddress>>) => Promise<void>) => {
    const at = parsePrinterAddress(text)
    setInvalid(!at)
    if (at) void run(kind, () => action(at))
  }

  return (
    <>
      <Text variant="heading">{t(`printers.${type}`)}</Text>
      <Button variant="outline" icon={Search} label={t(work === 'search' ? 'printers.searching' : 'printers.search')} loading={work === 'search'} disabled={work !== null} onPress={() => void search()} />
      {found?.length ? (
        <View>
          {found.map((address) => (
            <Row key={address} title={address} onPress={() => change(address)} />
          ))}
        </View>
      ) : null}
      <TextField
        label={t('printers.address')}
        hint={t('printers.addressHint')}
        value={text}
        onChangeText={change}
        placeholder="192.168.1.50"
        keyboardType="numbers-and-punctuation"
        autoCapitalize="none"
        autoCorrect={false}
        error={invalid ? t('printers.addressInvalid') : null}
      />
      <View>
        <Text variant="caption" weight="medium">
          {t('printers.paper')}
        </Text>
        <SegmentedControl options={PAPERS.map((value) => ({ value, label: t('printers.mm', { paper: value }) }))} value={paper} onChange={setPaper} />
      </View>
      {notice ? <Alert kind={notice.kind} message={notice.message} /> : null}
      <Button
        variant="outline"
        label={t('printers.test')}
        loading={work === 'test'}
        disabled={work !== null}
        onPress={() =>
          withAddress('test', async (at) => {
            await printerService.test(at, [t('printers.testTitle'), printerAddressText(at), t('printers.testAccents')])
            setNotice({ kind: 'success', message: t('printers.testSent') })
          })
        }
      />
      <Button
        label={t('printers.save')}
        loading={work === 'save'}
        disabled={work !== null}
        onPress={() =>
          withAddress('save', async (at) => {
            await printerService.save({ type, ...at, paperWidth: Number(paper) })
            await onDone()
          })
        }
      />
      {saved ? (
        <Button
          variant="dangerSoft"
          label={t('printers.remove')}
          disabled={work !== null}
          onPress={() =>
            confirmAction({
              title: t('printers.removeTitle'),
              body: t('printers.removeBody'),
              confirmLabel: t('printers.remove'),
              cancelLabel: t('common:cancel'),
              onConfirm: () =>
                void run('save', async () => {
                  await printerService.remove(type)
                  await onDone()
                })
            })
          }
        />
      ) : null}
      <Button variant="ghost" label={t('common:cancel')} onPress={onBack} disabled={work !== null} />
    </>
  )
}
