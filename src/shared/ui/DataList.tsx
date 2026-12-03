import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '../theme/theme'
import { Badge } from './Badge'
import { EmptyNote } from './EmptyNote'
import { SectionCard } from './SectionCard'
import { Text } from './Text'

export type DataRow = {
  key: string
  title: ReactNode
  subtitle?: string | null
  /** Right-aligned main figure and a smaller line under it. */
  value?: ReactNode
  valueSub?: string | null
  /** Anything extra under the row (badges, details). */
  extra?: ReactNode
  onPress?: () => void
}

type Props = { title: string; subtitle?: string | null; rows: DataRow[]; emptyText?: string; totalCount?: number | null; action?: ReactNode }

/**
 * The report tables on a phone: each row stacked (title + subtitle on the left, figure on the right) inside a section
 * card with its row count. One component for every "table" of the web's Reports page.
 */
export function DataList({ title, subtitle, rows, emptyText, totalCount, action }: Props) {
  const { t } = useTranslation('report')
  return (
    <SectionCard title={title} subtitle={subtitle} action={action ?? (rows.length > 0 ? <Badge label={String(totalCount ?? rows.length)} tone="neutral" /> : undefined)}>
      {rows.length === 0 ? (
        <EmptyNote>{emptyText ?? t('sections.noDataAvailable')}</EmptyNote>
      ) : (
        <View style={styles.list}>
          {rows.map((row) => (
            <View key={row.key} style={styles.item}>
              <View style={styles.line}>
                <View style={styles.main}>
                  {typeof row.title === 'string' ? <Text weight="medium">{row.title}</Text> : row.title}
                  {row.subtitle ? (
                    <Text variant="caption" tone="muted">
                      {row.subtitle}
                    </Text>
                  ) : null}
                </View>
                {row.value !== undefined ? (
                  <View style={styles.right}>
                    {typeof row.value === 'string' ? <Text variant="money" style={styles.value}>{row.value}</Text> : row.value}
                    {row.valueSub ? (
                      <Text variant="label">{row.valueSub}</Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
              {row.extra}
            </View>
          ))}
        </View>
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  list: { gap: theme.space.md },
  item: { gap: theme.space.sm, paddingBottom: theme.space.md, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  main: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end', gap: 2 },
  value: { fontSize: theme.fontSize.base }
})
