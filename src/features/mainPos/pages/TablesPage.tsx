import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Clock, LayoutGrid, Plus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Chip } from '@/shared/ui/Chip'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Tabs } from '@/shared/ui/Tabs'
import { Text } from '@/shared/ui/Text'
import { SettingsScreen } from '../components/SettingsScreen'
import { AreaForm, EditTableForm, NewTableForm } from '../components/TableForms'
import { AreaLine, TableLine } from '../components/TableLines'
import { inOrder, moveBy, NO_AREA, tableGroups } from '../domain/tableList'
import { useWork } from '@/shared/hooks/useWork'
import type { MainArea, MainTable, MainTables } from '../schemas'
import { mainSettingsService } from '../services/mainSettingsService'

type Tab = 'tables' | 'areas'
const ALL = 'all'

/** The restaurant's tables and areas (the desktop's Settings → Tables), without the floor plan. */
export function TablesPage() {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  // From the tables one sells at: back to them, not to Settings.
  const { from } = useLocalSearchParams<{ from?: string }>()
  const state = useLiveQuery<MainTables>({
    cacheKey: queryKey('main', 'tables', {}),
    fetcher: mainSettingsService.tables
  })
  const [tab, setTab] = useState<Tab>('tables')
  const [filter, setFilter] = useState(ALL)
  const [table, setTable] = useState<MainTable | 'new' | null>(null)
  const [area, setArea] = useState<MainArea | 'new' | null>(null)
  const { busy, failure, run } = useWork()
  const write = async (action: () => Promise<unknown>) => {
    if (await run(action)) await state.refetch()
  }
  const refresh = () => state.refetch()

  const add = tab === 'tables' ? { label: t('tables.addTable'), onPress: () => setTable('new') } : { label: t('tables.addArea'), onPress: () => setArea('new') }
  return (
    <SettingsScreen screen="tables" backTo={from === 'sell' ? () => router.navigate('/main/sell') : undefined} actions={[{ ...add, icon: Plus, primary: true }]} onRefresh={() => state.refetch()}>
      <QueryBoundary state={state} onRetry={() => void state.refetch()}>
        {({ tables, areas }) => {
          const live = tables.filter((row) => !row.deletedAt)
          const ordered = inOrder(areas)
          const groups = tableGroups(tables, areas)
          const nameOf = (name: string | null) => name ?? t('tables.uncategorized')
          // The chosen area may have been deleted meanwhile.
          const chosen = groups.some((group) => group.id === filter) ? filter : ALL
          const loose = groups.find((group) => group.id === NO_AREA)
          const areaIds = ordered.map((one) => one.id)
          const moveArea = (id: string, delta: -1 | 1) => void write(() => mainSettingsService.orderAreas(moveBy(areaIds, id, delta)))
          return (
            <>
              <Tabs<Tab>
                value={tab}
                onChange={setTab}
                tabs={[
                  {
                    value: 'tables',
                    label: t('tables.tabTables'),
                    icon: Clock,
                    count: live.length
                  },
                  {
                    value: 'areas',
                    label: t('tables.tabAreas'),
                    icon: LayoutGrid,
                    count: areas.length
                  }
                ]}
              />
              {failure ? <Alert message={failure} /> : null}
              {tab === 'tables' ? (
                <>
                  {groups.length > 1 ? (
                    <View style={styles.chips}>
                      <Chip label={`${t('tables.allAreas')} · ${live.length}`} selected={chosen === ALL} onPress={() => setFilter(ALL)} />
                      {groups.map((group) => (
                        <Chip key={group.id} label={`${nameOf(group.name)} · ${group.active.length + group.inactive.length}`} selected={chosen === group.id} onPress={() => setFilter(group.id)} />
                      ))}
                    </View>
                  ) : null}
                  {live.length === 0 ? <EmptyNote>{t('tables.noTablesYet')}</EmptyNote> : null}
                  {live.length === 0
                    ? null
                    : groups
                        .filter((group) => chosen === ALL || group.id === chosen)
                        .map((group) => {
                          const ids = group.active.map((row) => row.id)
                          const rows = [...group.active, ...group.inactive]
                          return (
                            <SectionCard
                              key={group.id}
                              title={nameOf(group.name)}
                              subtitle={t('tables.tablesCount', {
                                count: rows.length
                              })}
                            >
                              {rows.length === 0 ? (
                                <EmptyNote>
                                  {t('tables.noTablesInArea', {
                                    area: nameOf(group.name)
                                  })}
                                </EmptyNote>
                              ) : null}
                              <View>
                                {rows.map((row, i) => (
                                  <TableLine
                                    key={row.id}
                                    table={row}
                                    index={i}
                                    count={ids.length}
                                    busy={busy}
                                    onEdit={() => setTable(row)}
                                    onMove={(delta) => void write(() => mainSettingsService.orderTables(moveBy(ids, row.id, delta)))}
                                    onShow={(on) => void write(() => mainSettingsService.showTable(row.id, on))}
                                  />
                                ))}
                              </View>
                            </SectionCard>
                          )
                        })}
                  <Text variant="caption" tone="muted">
                    {t('tables.floorNote')}
                  </Text>
                </>
              ) : (
                <SectionCard title={t('tables.tabAreas')} subtitle={t('tables.areasDescription')}>
                  {ordered.length === 0 ? <EmptyNote>{t('tables.noAreas')}</EmptyNote> : null}
                  <View>
                    {ordered.map((row, i) => (
                      <AreaLine
                        key={row.id}
                        area={row}
                        index={i}
                        count={ordered.length}
                        tables={live.filter((one) => one.areaId === row.id).length}
                        busy={busy}
                        onEdit={() => setArea(row)}
                        onMove={(delta) => moveArea(row.id, delta)}
                      />
                    ))}
                  </View>
                  {loose && ordered.length ? (
                    <Alert
                      kind="info"
                      message={t('tables.tablesWithoutArea', {
                        count: loose.active.length + loose.inactive.length
                      })}
                    />
                  ) : null}
                </SectionCard>
              )}
              <SheetModal visible={table !== null} title={t(table === 'new' ? 'tables.newTable' : 'tables.editTable')} onClose={() => setTable(null)}>
                {table === 'new' ? (
                  <NewTableForm tables={live} areas={ordered} startArea={chosen === ALL || chosen === NO_AREA ? (ordered[0]?.id ?? null) : chosen} onClose={() => setTable(null)} onSaved={refresh} />
                ) : table ? (
                  <EditTableForm table={table} areas={ordered} onClose={() => setTable(null)} onSaved={refresh} />
                ) : null}
              </SheetModal>
              <SheetModal visible={area !== null} title={t(area === 'new' ? 'tables.addArea' : 'tables.editArea')} onClose={() => setArea(null)}>
                {area ? (
                  <AreaForm
                    area={area === 'new' ? null : area}
                    position={area === 'new' ? 0 : areaIds.indexOf(area.id) + 1}
                    total={ordered.length}
                    moving={busy}
                    onMove={(delta) => (area === 'new' ? undefined : moveArea(area.id, delta))}
                    onClose={() => setArea(null)}
                    onSaved={refresh}
                  />
                ) : null}
              </SheetModal>
            </>
          )
        }}
      </QueryBoundary>
    </SettingsScreen>
  )
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm }
})
