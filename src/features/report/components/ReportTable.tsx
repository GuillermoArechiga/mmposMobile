import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { DataList, type DataRow } from '@/shared/ui/DataList'
import { DataTable, type Column } from '@/shared/ui/DataTable'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SectionCard } from '@/shared/ui/SectionCard'
import { useReportText } from '../hooks/useReportText'

type Props<T> = {
  title: string
  subtitle?: string
  emptyText?: string
  totalCount?: number
  rows: readonly T[]
  rowKey: (row: T) => string
  columns: readonly Column<T>[]
  /** The same row where the columns do not fit. */
  card: (row: T) => Omit<DataRow, 'key'>
  onPress?: (row: T) => void
  rowLabel?: (row: T) => string
  /** What a row shows under it while it is open. */
  expanded?: (row: T) => ReactNode
}

/** The desktop's ReportTable: a table where all its columns fit, a list of rows where they do not (a phone, a narrow column). */
export function ReportTable<T>({ title, subtitle, emptyText, totalCount, rows, rowKey, columns, card, ...table }: Props<T>) {
  const { t } = useReportText()
  const [width, setWidth] = useState(0)
  const needed = columns.reduce((sum, column) => sum + column.width, 0) + 2 * (theme.cardPadding + 2 * theme.borderWidth)
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width >= needed ? (
        <SectionCard title={title} subtitle={subtitle} action={rows.length > 0 ? <Badge label={String(totalCount ?? rows.length)} /> : undefined}>
          {rows.length === 0 ? <EmptyNote>{emptyText ?? t('sections.noDataAvailable')}</EmptyNote> : <DataTable columns={columns} rows={rows} rowKey={rowKey} {...table} />}
        </SectionCard>
      ) : (
        <DataList title={title} subtitle={subtitle} emptyText={emptyText} totalCount={totalCount} rows={rows.map((row) => ({ key: rowKey(row), ...card(row) }))} />
      )}
    </View>
  )
}
