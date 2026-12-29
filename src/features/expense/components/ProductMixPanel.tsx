import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Package, TriangleAlert } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { TextLink } from '@/shared/ui/TextLink'
import { toneColors } from '@/shared/ui/tone'
import { adminRoute } from '@/shared/navigation/adminRoute'
import type { BreakEven } from '../schemas'

const VISIBLE = 6

/** The "why" behind the margin: every product sold, what each earns and how many it takes to cover the month's expenses. */
export function ProductMixPanel({ data }: { data: BreakEven | null }) {
  const { t } = useTranslation('expenses')
  const format = useFormatters()
  const router = useRouter()
  const [showAll, setShowAll] = useState(false)
  if (!data || data.expensesTotal === 0) return null

  const products = data.products
  const costed = products.filter((p) => p.hasCost).length
  const rows = showAll ? products : products.slice(0, VISIBLE)
  const incomplete = data.costCoverage < 100 || data.productsMissingCost > 0
  const warn = toneColors('warning')

  return (
    <SectionCard
      icon={Package}
      title={t('productMix.title')}
      subtitle={products.length === 0 ? t('productMix.noSales') : t('productMix.subtitle', { count: products.length, period: t(`productMix.period.${data.marginSource}`), margin: format.percent(data.marginPct) })}
    >
      {data.unitsToBreakEven !== null ? (
        <Text variant="caption" style={styles.note}>
          {t('productMix.summary', { avg: format.money(data.avgProfitPerUnit ?? 0), units: format.number(data.unitsToBreakEven), expenses: format.moneyWhole(data.expensesTotal) })}
        </Text>
      ) : null}
      {incomplete ? (
        <View style={[styles.warn, { backgroundColor: warn.bg }]}>
          <TriangleAlert size={14} color={warn.fg} />
          <View style={styles.flex}>
            <Text variant="caption" style={{ color: warn.fg }}>
              {t('productMix.incomplete', { pct: format.percent(data.costCoverage), count: data.productsMissingCost })}
            </Text>
            <TextLink label={t('productMix.addCosts')} onPress={() => router.navigate(adminRoute('/manager/items') as never)} />
          </View>
        </View>
      ) : null}

      {rows.map((p) => (
        <View key={`${p.itemId}:${p.variationId ?? ''}`} style={[styles.product, p.hasCost ? null : styles.dim]}>
          <View style={styles.line}>
            <View style={styles.flex}>
              <Text weight="medium" numberOfLines={1}>
                {p.name}
              </Text>
              <Text variant="label">{t('productMix.sold', format.count(p.units))}</Text>
            </View>
            <View style={styles.right}>
              <Text weight="semibold">{p.hasCost ? format.money(p.unitProfit) : '—'}</Text>
              <Text variant="label">{p.hasCost ? format.percent(p.marginPct) : t('productMix.noCost')}</Text>
            </View>
          </View>
          <View style={styles.line}>
            <Text variant="label" style={styles.cell}>
              {t('productMix.col.price')} {format.money(p.avgPrice)}
            </Text>
            <Text variant="label" style={styles.cell}>
              {t('productMix.col.cost')} {p.hasCost ? format.money(p.unitCost) : '—'}
            </Text>
            <Text variant="label" weight="semibold" style={styles.cell}>
              {t('productMix.col.toCover')} {p.unitsToCover !== null ? format.number(p.unitsToCover) : '—'}
            </Text>
          </View>
          {p.hasCost ? (
            <View style={styles.line}>
              <ProgressBar value={Math.min(100, p.profitShare)} height={5} />
              <Text variant="label">{format.percent(p.profitShare)}</Text>
            </View>
          ) : null}
        </View>
      ))}

      {products.length > 0 ? (
        <View style={styles.footer}>
          <Text variant="label" style={styles.flex}>
            {t('productMix.footnote', { costed, total: products.length })}
          </Text>
          {products.length > VISIBLE ? <Button variant="ghost" label={showAll ? t('productMix.showLess') : t('productMix.showAll', { count: products.length })} onPress={() => setShowAll((v) => !v)} /> : null}
        </View>
      ) : null}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  note: { padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  warn: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.field },
  product: { gap: theme.space.xs, paddingBottom: theme.space.md, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  dim: { opacity: 0.7 },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  right: { alignItems: 'flex-end' },
  cell: { flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
