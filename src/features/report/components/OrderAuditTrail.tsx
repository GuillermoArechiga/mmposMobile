import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { auditDiffEntries, auditOrderTotal, auditPayment, formatAuditValue, translatedLookup, type Lookup } from '../domain/audit'
import type { AuditLog } from '../schemas'

const lookupFor = (t: TFunction): Lookup => (key) => {
  const text = t(key, { defaultValue: '' })
  return text ? text : null
}

/** An order's history: who did what and when, with the order total, payment and field changes of each entry. */
export function OrderAuditTrail({ auditLogs }: { auditLogs: AuditLog[] }) {
  const { t } = useTranslation(['report', 'orders', 'user'])
  const format = useFormatters()
  const lookup = lookupFor(t)
  const lookupIn = (ns: string): Lookup => (key) => lookup(`${ns}:${key}`)

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text weight="semibold">{t('report:sections.auditTrail')}</Text>
        <Badge label={String(auditLogs.length)} tone="neutral" />
      </View>
      {auditLogs.length === 0 ? (
        <EmptyNote>{t('report:sections.noAuditLogs')}</EmptyNote>
      ) : (
        auditLogs.map((log) => {
          const changes = auditDiffEntries(log.diff)
          const total = auditOrderTotal(log.metadata, format.money)
          const payment = auditPayment(log.action, log.metadata)
          return (
            <View key={log.id} style={styles.entry}>
              <View style={styles.head}>
                <View style={styles.flex}>
                  <Text weight="semibold">{translatedLookup('report:auditActions', log.action, lookup, true)}</Text>
                  <Text variant="caption" tone="muted">
                    {log.userName} · {translatedLookup('user:roles', log.userRole, lookup)}
                  </Text>
                </View>
                <Text variant="caption" tone="muted">
                  {format.dateTime(log.createdAt)}
                </Text>
              </View>
              {payment ? (
                <Chip text={`${format.money(payment.amount)} · ${translatedLookup('orders:method', payment.method, lookup)}`} tone="info" />
              ) : null}
              {total ? <Chip text={`${t('report:sections.orderTotal')}: ${total}`} tone="primary" /> : null}
              {changes.length === 0 ? (
                payment ? null : (
                  <Text variant="caption" tone="muted">
                    {log.summary || '-'}
                  </Text>
                )
              ) : (
                <View style={styles.changes}>
                  {changes.map(([field, values]) => (
                    <Text key={`${log.id}-${field}`} variant="caption" style={styles.change}>
                      <Text variant="caption" weight="semibold">
                        {fieldLabel(field, log, lookup, t)}
                      </Text>
                      : {formatAuditValue(values.before, field, { lookup: lookupIn('orders'), money: format.money })} {'->'}{' '}
                      {formatAuditValue(values.after, field, { lookup: lookupIn('orders'), money: format.money })}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          )
        })
      )}
    </View>
  )
}

function fieldLabel(field: string, log: AuditLog, lookup: Lookup, t: TFunction): string {
  if (log.entityType === 'ORDER_ITEM' && field === 'subtotal') return t('report:table.itemSubtotal')
  if (log.entityType === 'ORDER_ITEM' && field === 'total') return t('report:table.itemTotal')
  return translatedLookup('report:auditFields', field, lookup, true)
}

function Chip({ text, tone }: { text: string; tone: 'info' | 'primary' }) {
  const { fg, bg } = toneColors(tone)
  return (
    <Text variant="caption" weight="semibold" style={[styles.pill, { color: fg, backgroundColor: bg }]}>
      {text}
    </Text>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md },
  flex: { flex: 1 },
  entry: { gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  changes: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  change: { padding: theme.space.sm, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  pill: { alignSelf: 'flex-start', paddingHorizontal: theme.space.md, paddingVertical: theme.space.xs, borderRadius: theme.radius.field }
})
