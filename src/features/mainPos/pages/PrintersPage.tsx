import { useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { ChevronRight, LayoutTemplate, Printer as PrinterIcon, Star, Tag, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { PrinterForm } from '../components/PrinterForm'
import { cardBody } from '@/shared/ui/splitAccess'
import { SettingsScreen } from '../components/SettingsScreen'
import { TicketDesigner } from '../components/TicketDesigner'
import { printerAddressText } from '../domain/printerAddress'
import { useWork } from '../hooks/useWork'
import type { Printer } from '../schemas'
import { printerService } from '../services/printerService'

type View_ = { name: 'list' } | { name: 'design' } | { name: 'form'; printer: Printer | null }
const LIST: View_ = { name: 'list' }

/** The desktop's Settings → Printers: the list, a page to add or edit one, and the design of the tickets. */
export function PrintersPage() {
  const { t } = useTranslation('printer')
  const [view, setView] = useState<View_>(LIST)
  const back = () => setView(LIST)
  if (view.name === 'design') {
    return (
      <SettingsScreen key="design" screen="printers" title={t('ticketDesign')} subtitle={t('ticketDesignDesc')} backTo={back}>
        <TicketDesigner />
      </SettingsScreen>
    )
  }
  if (view.name === 'form') {
    return (
      <SettingsScreen key="form" screen="printers" title={t(view.printer ? 'editPrinter' : 'addPrinter')} subtitle={view.printer?.name ?? t('configureNewPrinter')} backTo={back}>
        <PrinterForm printer={view.printer} onClose={back} />
      </SettingsScreen>
    )
  }
  return <PrinterList onDesign={() => setView({ name: 'design' })} onEdit={(printer) => setView({ name: 'form', printer })} />
}

function PrinterList({ onDesign, onEdit }: { onDesign: () => void; onEdit: (printer: Printer | null) => void }) {
  const { t } = useTranslation('printer')
  const printers = useLiveQuery<Printer[]>({ cacheKey: queryKey('main', 'printers', {}), fetcher: printerService.list })
  const { busy, failure, run } = useWork()
  const write = async (action: () => Promise<unknown>) => {
    if (await run(action)) await printers.refetch()
  }
  return (
    <SettingsScreen
      screen="printers"
      subtitle={t('managePrinters')}
      actions={[
        { label: t('ticketDesign'), icon: LayoutTemplate, onPress: onDesign },
        { label: t('addPrinter'), icon: PrinterIcon, primary: true, onPress: () => onEdit(null) }
      ]}
      onRefresh={() => printers.refetch()}
    >
      {failure ? <Alert message={failure} /> : null}
      <QueryBoundary state={printers} onRetry={() => void printers.refetch()} skeleton={<ListSkeleton rows={3} />}>
        {(rows) =>
          rows.length === 0 ? (
            <Card large>
              <View style={styles.empty}>
                <PrinterIcon size={32} color={theme.color.textFaint} />
                <Text weight="semibold">{t('noPrinters')}</Text>
                <Text variant="caption" tone="muted" style={styles.centered}>
                  {t('noPrintersDesc')}
                </Text>
                <Button block={false} label={t('addPrinter')} onPress={() => onEdit(null)} />
              </View>
            </Card>
          ) : (
            <ResponsiveGrid minItem={300} max={2}>
              {rows.map((printer) => (
                <PrinterCard
                  key={printer.id}
                  printer={printer}
                  busy={busy}
                  onEdit={() => onEdit(printer)}
                  onDefault={() => void write(() => printerService.setDefault(printer.id))}
                  onActive={(on) => void write(() => printerService.setActive(printer.id, on))}
                  onRemove={() =>
                    confirmAction({
                      title: t('deleteConfirm', { name: printer.name }),
                      confirmLabel: t('common:delete'),
                      cancelLabel: t('common:cancel'),
                      onConfirm: () => void write(() => printerService.remove(printer.id))
                    })
                  }
                />
              ))}
            </ResponsiveGrid>
          )
        }
      </QueryBoundary>
    </SettingsScreen>
  )
}

type CardProps = {
  printer: Printer
  busy: boolean
  onEdit: () => void
  onDefault: () => void
  onActive: (on: boolean) => void
  onRemove: () => void
}

/** A row of the desktop's table, as a card: there is no room for eight columns on a phone. Tapping it opens it. */
function PrinterCard({ printer, busy, onEdit, onDefault, onActive, onRemove }: CardProps) {
  const { t } = useTranslation('printer')
  const { name, type, address, port, station, paperWidth, copies, isDefault, isActive } = printer
  const onNetwork = printer.connection === 'network' && address !== null
  const Icon = type === 'label' ? Tag : PrinterIcon
  return (
    <Card style={styles.card} onPress={onEdit} hasButtons>
      <View style={styles.head}>
        <View style={styles.icon}>
          <Icon size={18} color={theme.color.primary} />
        </View>
        <View style={styles.fill} {...cardBody(onEdit, `${t('common:edit')}: ${name}`)}>
          <Text weight="semibold">{name}</Text>
          <Text variant="caption" tone={onNetwork ? 'muted' : 'error'}>
            {onNetwork ? printerAddressText({ address, port }) : t('unreachable')}
          </Text>
        </View>
        <Switch
          value={isActive}
          onValueChange={onActive}
          disabled={busy}
          accessibilityLabel={`${name}: ${t(isActive ? 'on' : 'off')}`}
          trackColor={{ false: theme.color.neutral, true: theme.color.primary }}
          thumbColor={theme.color.on.primary}
        />
      </View>
      <View style={styles.badges}>
        {isDefault ? <Badge tone="warning" label={t('default')} /> : null}
        <Badge label={t(`types.${type}`)} />
        {station ? <Badge label={station} /> : null}
        <Badge label={`${paperWidth} mm`} />
        <Badge label={`${copies}x`} />
      </View>
      <View style={styles.actions}>
        {isDefault ? null : <IconButton icon={Star} label={`${t('setDefault')}: ${name}`} onPress={onDefault} disabled={busy} />}
        <IconButton icon={Trash2} tone="error" label={`${t('common:delete')}: ${name}`} onPress={onRemove} disabled={busy} />
        <ChevronRight size={16} color={theme.color.textFaint} style={styles.chevron} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.xl },
  centered: { textAlign: 'center' },
  card: { flexGrow: 1, gap: theme.space.md, borderRadius: theme.radius.hero },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  icon: { width: 40, height: 40, borderRadius: theme.radius.card, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  fill: { flex: 1, minWidth: 0 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  chevron: { alignSelf: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.space.md }
})
