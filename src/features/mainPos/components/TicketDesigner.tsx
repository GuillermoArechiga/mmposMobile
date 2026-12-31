import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Save } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { FormSkeleton } from '@/shared/ui/Skeleton'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Tabs } from '@/shared/ui/Tabs'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { kindsFor, sectionsFor, type DesignSection, type DesignToggle, type TicketDesign, type TicketKind, type TicketStyle } from '../domain/ticketDesign'
import { useMain } from '../hooks/useMain'
import { useWork } from '@/shared/hooks/useWork'
import type { TicketPreview } from '../schemas'
import { printerService } from '../services/printerService'
import { TicketPaper } from './TicketPaper'

const PREVIEW_MS = 250
const MAX_TEXT = 200
const DEFAULT_STYLE: TicketStyle = { spacing: 'normal', size: 'normal', font: 'sans' }
const SPACINGS = ['normal', 'relaxed', 'loose'] as const
const SIZES = ['normal', 'large'] as const

const KIND_NAMES = { kitchen: 'kindKitchen', bar: 'kindBar', product: 'kindProduct', final: 'kindFinal', pre_check: 'kindPreCheck', shift_close: 'kindShiftClose' } as const satisfies Record<TicketKind, string>
const HEADER_EXAMPLES: Partial<Record<TicketKind, string>> = { kitchen: 'headerPlaceholderKitchen', bar: 'headerPlaceholderBar', shift_close: 'headerPlaceholderShiftClose' }
// The shift report uses the same settings for its own lines.
const SHIFT_TOGGLES: Partial<Record<DesignToggle, string>> = {
  showOrderNumber: 'showShiftNumber',
  showDate: 'showShiftTimes',
  showStaffName: 'showShiftOpenedBy',
  showItemNotes: 'showShiftTopProducts',
  showTax: 'showShiftVoids'
}
const SECTION_NAMES = { header: 'header', order: 'orderDetails', items: 'items', totals: 'totals', footer: 'footer' } as const
const SHIFT_SECTIONS: Partial<Record<DesignSection['id'], string>> = { order: 'shiftDetails', items: 'shiftSales', totals: 'shiftExtras' }

/**
 * The desktop's ticket designer (TicketDesignEditor.jsx): what each ticket shows, with the ticket as it will print beside
 * it. No choice of font: only printers installed in a computer have one.
 */
export function TicketDesigner() {
  const { t } = useTranslation('printer')
  const { posType } = useMain()
  const { isCompact } = useWindowClass()
  const [kind, setKind] = useState<TicketKind>('final')
  // What was changed and not saved, of every ticket: looking at another one does not lose it.
  const [edits, setEdits] = useState<Partial<Record<TicketKind, Partial<TicketDesign>>>>({})
  const [saved, setSaved] = useState(false)
  const [chosenStyle, setChosenStyle] = useState<TicketStyle | null>(null)
  const { busy, failure, run } = useWork()
  const styling = useWork()
  const savedStyle = useLiveQuery<TicketStyle>({ cacheKey: queryKey('main', 'ticketStyle', {}), fetcher: printerService.style })
  const style = chosenStyle ?? savedStyle.data ?? DEFAULT_STYLE
  const design = useLiveQuery<TicketDesign>({ cacheKey: queryKey('main', 'ticketDesign', { kind }), fetcher: () => printerService.design(kind) })

  const change = (patch: Partial<TicketDesign>) => {
    setSaved(false)
    setEdits((all) => ({ ...all, [kind]: { ...all[kind], ...patch } }))
  }
  // Of the whole device, so it is saved at once.
  const changeStyle = async (next: TicketStyle) => {
    setChosenStyle(next)
    if (!(await styling.run(() => printerService.saveStyle(next)))) setChosenStyle(null)
  }
  const save = async (current: TicketDesign) => {
    if (!(await run(() => printerService.saveDesign(kind, current)))) return
    await design.refetch()
    setEdits((all) => ({ ...all, [kind]: undefined }))
    setSaved(true)
  }

  return (
    <>
      <Badge label={t(posType === 'RESTAURANT' ? 'editingForRestaurant' : 'editingForRetail')} />
      <Tabs
        value={kind}
        onChange={(next) => {
          setSaved(false)
          setKind(next)
        }}
        tabs={kindsFor(posType).map((value) => ({ value, label: t(KIND_NAMES[value]) }))}
      />
      <Text variant="caption" tone="muted">
        {t(`${KIND_NAMES[kind]}Desc`)}
      </Text>
      <QueryBoundary key={kind} state={design} onRetry={() => void design.refetch()} skeleton={<FormSkeleton fields={4} label={t('ticketDesign')} />}>
        {(stored) => {
          const current: TicketDesign = { ...stored, ...edits[kind] }
          return (
            <>
              <View style={isCompact ? styles.stack : styles.columns}>
                <View style={[styles.stack, isCompact ? null : styles.column]}>
                  <StyleCard style={style} busy={styling.busy} failure={styling.failure} onChange={(next) => void changeStyle(next)} />
                  {sectionsFor(kind, posType).map((section) => (
                    <DesignCard key={section.id} kind={kind} section={section} design={current} onChange={change} />
                  ))}
                </View>
                <View style={isCompact ? null : styles.column}>
                  <SectionCard title={t('livePreview')} subtitle={t(KIND_NAMES[kind])}>
                    <Preview kind={kind} design={current} style={style} />
                  </SectionCard>
                </View>
              </View>
              {failure ? <Alert message={failure} /> : null}
              {saved ? <Alert kind="success" message={t('designSaved')} /> : null}
              <Button icon={Save} label={t('common:save')} loading={busy} onPress={() => void save(current)} />
            </>
          )
        }}
      </QueryBoundary>
    </>
  )
}

/** Spacing and size of every ticket this device prints. */
function StyleCard({ style, busy, failure, onChange }: { style: TicketStyle; busy: boolean; failure: string | null; onChange: (style: TicketStyle) => void }) {
  const { t } = useTranslation('printer')
  return (
    <SectionCard title={t('style.title')} subtitle={t('style.hint')}>
      <View style={styles.choice} pointerEvents={busy ? 'none' : 'auto'}>
        <Text weight="medium">{t('style.spacing.label')}</Text>
        <SegmentedControl options={SPACINGS.map((value) => ({ value, label: t(`style.spacing.${value}`) }))} value={style.spacing} onChange={(spacing) => onChange({ ...style, spacing })} />
      </View>
      <View style={styles.choice} pointerEvents={busy ? 'none' : 'auto'}>
        <Text weight="medium">{t('style.size.label')}</Text>
        <SegmentedControl options={SIZES.map((value) => ({ value, label: t(`style.size.${value}`) }))} value={style.size} onChange={(size) => onChange({ ...style, size })} />
      </View>
      {failure ? <Alert message={failure} /> : null}
    </SectionCard>
  )
}

function DesignCard({ kind, section, design, onChange }: { kind: TicketKind; section: DesignSection; design: TicketDesign; onChange: (patch: Partial<TicketDesign>) => void }) {
  const { t } = useTranslation('printer')
  const shift = kind === 'shift_close'
  return (
    <SectionCard title={t((shift && SHIFT_SECTIONS[section.id]) || SECTION_NAMES[section.id])}>
      {section.id === 'header' ? (
        <TextField label={t('headerText')} placeholder={t(HEADER_EXAMPLES[kind] ?? 'headerPlaceholderDefault')} value={design.headerText} onChangeText={(headerText) => onChange({ headerText })} maxLength={MAX_TEXT} />
      ) : null}
      {section.id === 'footer' ? (
        <TextField label={t('footerMessage')} placeholder={t(shift ? 'footerPlaceholderShiftClose' : 'footerPlaceholder')} value={design.footerText} onChangeText={(footerText) => onChange({ footerText })} maxLength={MAX_TEXT} />
      ) : null}
      {section.toggles.length ? (
        <View>
          {section.toggles.map((toggle) => (
            <SwitchRow
              key={toggle}
              label={t((shift && SHIFT_TOGGLES[toggle]) || toggle)}
              hint={toggle === 'showItemNotes' && !shift ? t('showItemNotesHint') : null}
              value={design[toggle]}
              onChange={(on) => onChange({ [toggle]: on })}
            />
          ))}
        </View>
      ) : null}
    </SectionCard>
  )
}

const SOURCES = { ORDER: 'previewSourceOrder', CATALOG: 'previewSourceCatalog', SAMPLE: 'previewSourceSample' } as const

/** The ticket made by what really prints, with the changes not saved yet. */
function Preview({ kind, design, style }: { kind: TicketKind; design: TicketDesign; style: TicketStyle }) {
  const { t } = useTranslation('printer')
  const [ticket, setTicket] = useState<TicketPreview | null>(null)
  const { failure, run } = useWork()
  const asked = JSON.stringify([kind, design, style])
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      const [askedKind, askedDesign, askedStyle] = JSON.parse(asked) as [TicketKind, TicketDesign, TicketStyle]
      void run(async () => {
        const next = await printerService.preview(askedKind, askedDesign, askedStyle)
        if (current) setTicket(next)
      })
    }, PREVIEW_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
    // `run` is new on every render; what is asked decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])

  if (failure) return <Alert message={failure} />
  if (!ticket) return <FormSkeleton fields={3} label={t('livePreview')} />
  const printed = 'lines' in ticket
  return (
    <>
      <TicketPaper ticket={ticket} />
      <Text variant="caption" tone="muted" style={styles.centered}>
        {[t(SOURCES[ticket.source]), printed ? t('previewPaper', { width: ticket.paperWidth }) : null].filter(Boolean).join(' · ')}
      </Text>
      {printed && ticket.style.size === 'large' ? (
        <Text variant="caption" tone="muted" style={styles.centered}>
          {t('previewThermalLarge')}
        </Text>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  stack: { gap: theme.space.lg },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.lg },
  column: { flex: 1, minWidth: 0 },
  choice: { gap: theme.space.sm },
  centered: { textAlign: 'center' }
})
