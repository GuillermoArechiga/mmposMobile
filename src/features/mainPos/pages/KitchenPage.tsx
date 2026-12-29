import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChefHat, Pencil, Plus, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { confirmAction } from '@/shared/ui/confirm'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SheetModal } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { SettingsScreen } from '../components/SettingsScreen'
import { useWork } from '../hooks/useWork'
import type { Kitchens, KitchenStation } from '../schemas'
import { mainSettingsService } from '../services/mainSettingsService'

const MAX_NAME = 40

/**
 * How the kitchen is split (the desktop's Settings → Kitchens). No stations: one kitchen that shows every order. With
 * them, each category is prepared at one and every kitchen display chooses the station it shows.
 */
export function KitchenPage() {
  const { t } = useTranslation('mainAdmin')
  const kitchens = useLiveQuery<Kitchens>({
    cacheKey: queryKey('main', 'kitchens', {}),
    fetcher: mainSettingsService.kitchens
  })
  const { busy, failure, run } = useWork()
  const [editing, setEditing] = useState<KitchenStation | 'new' | null>(null)
  const remove = (station: KitchenStation) =>
    confirmAction({
      title: t('kitchen.deleteConfirm', { name: station.name }),
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
      onConfirm: async () => {
        if (await run(() => mainSettingsService.deleteKitchen(station.id))) await kitchens.refetch()
      }
    })
  return (
    <SettingsScreen
      screen="kitchen"
      actions={[
        {
          label: t('kitchen.addStation'),
          icon: Plus,
          primary: true,
          onPress: () => setEditing('new')
        }
      ]}
      onRefresh={() => kitchens.refetch()}
    >
      <Text tone="secondary">{t('kitchen.desc')}</Text>
      {failure ? <Alert message={failure} /> : null}
      <QueryBoundary state={kitchens} onRetry={() => void kitchens.refetch()}>
        {({ stations, categories }) => (
          <>
            {stations.length === 0 ? (
              <Card large>
                <View style={styles.single}>
                  <ChefHat size={36} color={theme.color.textFaint} />
                  <Text weight="semibold">{t('kitchen.singleTitle')}</Text>
                  <Text variant="caption" tone="subtle" style={styles.centered}>
                    {t('kitchen.singleBody')}
                  </Text>
                </View>
              </Card>
            ) : null}
            <ResponsiveGrid minItem={300} max={2}>
              {stations.map((station) => (
                <Card key={station.id} style={styles.station}>
                  <View style={styles.head}>
                    <View style={styles.icon}>
                      <ChefHat size={20} color={theme.color.warning} />
                    </View>
                    <View style={styles.fill}>
                      <Text weight="semibold">{station.name}</Text>
                      {station.isDefault ? <Badge tone="warning" label={t('kitchen.defaultBadge')} /> : null}
                    </View>
                    <IconButton icon={Pencil} label={`${t('common:edit')}: ${station.name}`} onPress={() => setEditing(station)} disabled={busy} />
                    <IconButton icon={Trash2} tone="error" label={`${t('common:delete')}: ${station.name}`} onPress={() => remove(station)} disabled={busy} />
                  </View>
                  <View style={styles.badges}>
                    {station.categoryIds.length === 0 ? (
                      <Text variant="label">{t('kitchen.noneChosen')}</Text>
                    ) : (
                      station.categoryIds.map((id) => <Badge key={id} label={categories.find((category) => category.id === id)?.name ?? '—'} />)
                    )}
                  </View>
                </Card>
              ))}
            </ResponsiveGrid>
            <SheetModal visible={editing !== null} title={t(editing === 'new' ? 'kitchen.newStation' : 'kitchen.editStation')} onClose={() => setEditing(null)}>
              {editing ? (
                <StationForm
                  station={editing === 'new' ? null : editing}
                  stations={stations}
                  categories={categories.filter((category) => !category.deletedAt)}
                  onClose={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null)
                    void kitchens.refetch()
                  }}
                />
              ) : null}
            </SheetModal>
          </>
        )}
      </QueryBoundary>
      <Text variant="caption" tone="muted">
        {t('kitchen.howToUse')}
      </Text>
    </SettingsScreen>
  )
}

/** A category belongs to one station: choosing one that another has moves it (the list says where it is now). */
function StationForm({ station, stations, categories, onClose, onSaved }: { station: KitchenStation | null; stations: KitchenStation[]; categories: Kitchens['categories']; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const [name, setName] = useState(station?.name ?? '')
  const [isDefault, setIsDefault] = useState(station?.isDefault ?? stations.length === 0)
  const [chosen, setChosen] = useState<string[]>(station?.categoryIds ?? [])
  const heldBy = (categoryId: string) => stations.find((other) => other.id !== station?.id && other.categoryIds.includes(categoryId))
  const save = async () => {
    if (
      await run(() =>
        mainSettingsService.saveKitchen({
          id: station?.id,
          name: name.trim(),
          isDefault,
          categoryIds: chosen
        })
      )
    )
      onSaved()
  }
  return (
    <>
      {failure ? <Alert message={failure} /> : null}
      <TextField label={t('kitchen.name')} value={name} onChangeText={setName} maxLength={MAX_NAME} placeholder={t('kitchen.namePlaceholder')} autoFocus={!station} />
      <SwitchRow label={t('kitchen.isDefault')} hint={t('kitchen.isDefaultHint')} value={isDefault} onChange={setIsDefault} />
      <View>
        <Text variant="label">{t('kitchen.categories')}</Text>
        {categories.length === 0 ? <EmptyNote>{t('kitchen.noCategories')}</EmptyNote> : null}
        {categories.map(({ id, name: category }) => {
          const on = chosen.includes(id)
          const other = on ? null : heldBy(id)
          return (
            <SwitchRow
              key={id}
              label={category}
              hint={other ? t('kitchen.currentlyAt', { station: other.name }) : null}
              value={on}
              onChange={() => setChosen((ids) => (on ? ids.filter((c) => c !== id) : [...ids, id]))}
            />
          )
        })}
      </View>
      <View style={styles.bar}>
        <Button variant="ghost" block={false} label={t('common:cancel')} disabled={busy} onPress={onClose} />
        <Button block={false} label={t('common:save')} loading={busy} disabled={!name.trim()} onPress={() => void save()} />
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.space.md },
  single: {
    alignItems: 'center',
    gap: theme.space.md,
    paddingVertical: theme.space.xl
  },
  centered: { textAlign: 'center', maxWidth: 420 },
  station: { flexGrow: 1, borderRadius: theme.radius.hero },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  icon: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.warningTint
  },
  fill: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: theme.space.xs },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.space.sm,
    paddingTop: theme.space.md
  }
})
