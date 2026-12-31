import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChefHat, Pencil, Plus, Trash2, X } from 'lucide-react-native'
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
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal, useRaiseInSheet } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { SettingsScreen } from '../components/SettingsScreen'
import { useWork } from '../hooks/useWork'
import type { Kitchens, KitchenStation } from '../schemas'
import { mainSettingsService } from '../services/mainSettingsService'

const MAX_NAME = 40
const MAX_FOUND = 6
const KITCHEN_PRINTER = ''
/** Without accents or capitals, to compare names. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * How the kitchen is split (the desktop's Settings → Kitchens). No stations: one kitchen that shows every order. With
 * them, each category (or a single product) is prepared at one, every kitchen display chooses the station it shows,
 * and each station can have its own printer.
 */
export function KitchenPage() {
  const { t } = useTranslation('mainAdmin')
  const kitchens = useLiveQuery<Kitchens>({
    cacheKey: queryKey('main', 'kitchens', {}),
    fetcher: mainSettingsService.kitchens
  })
  const { busy, failure, run } = useWork()
  const [editing, setEditing] = useState<KitchenStation | 'new' | null>(null)
  const track = async (on: boolean) => {
    if (await run(() => mainSettingsService.trackOrders(on))) await kitchens.refetch()
  }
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
        {({ tracking, stations, categories, products, printers }) => (
          <>
            <Card>
              <SwitchRow label={t('kitchen.tracking')} hint={t('kitchen.trackingHint')} value={tracking} onChange={(on) => void track(on)} disabled={busy} />
            </Card>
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
                    {station.printerId && printers.some((p) => p.id === station.printerId) ? <Badge tone="info" label={printers.find((p) => p.id === station.printerId)?.name ?? ''} /> : null}
                    {station.itemIds.map((id) => (
                      <Badge key={id} label={products.find((product) => product.id === id)?.name ?? '—'} />
                    ))}
                    {station.categoryIds.length + station.itemIds.length === 0 ? (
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
                  products={products}
                  printers={printers}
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

/** A category (or product) belongs to one station: choosing one that another has moves it (the list says where it is now). */
function StationForm({ station, stations, categories, products, printers, onClose, onSaved }: Omit<Kitchens, 'tracking'> & { station: KitchenStation | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const [name, setName] = useState(station?.name ?? '')
  const [isDefault, setIsDefault] = useState(station?.isDefault ?? stations.length === 0)
  const [chosen, setChosen] = useState<string[]>(station?.categoryIds ?? [])
  const [itemIds, setItemIds] = useState<string[]>(station?.itemIds ?? [])
  const [printerId, setPrinterId] = useState(printers.some((p) => p.id === station?.printerId) ? (station?.printerId ?? KITCHEN_PRINTER) : KITCHEN_PRINTER)
  const [search, setSearch] = useState('')
  const found = search.trim() ? products.filter((p) => !itemIds.includes(p.id) && plain(p.name).includes(plain(search.trim()))).slice(0, MAX_FOUND) : []
  const searchRef = useRef<ComponentRef<typeof View>>(null)
  const raise = useRaiseInSheet()
  useEffect(() => {
    if (search) raise(searchRef.current)
  }, [search, raise])
  const heldBy = (categoryId: string) => stations.find((other) => other.id !== station?.id && other.categoryIds.includes(categoryId))
  const save = async () => {
    if (
      await run(() =>
        mainSettingsService.saveKitchen({
          id: station?.id,
          name: name.trim(),
          isDefault,
          categoryIds: chosen,
          itemIds,
          printerId: printerId || null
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
      {printers.length > 0 ? (
        <View style={styles.group}>
          <SelectField label={t('kitchen.printer')} value={printerId} options={[{ value: KITCHEN_PRINTER, label: t('kitchen.defaultPrinter') }, ...printers.map((p) => ({ value: p.id, label: p.name }))]} onChange={setPrinterId} />
          <Text variant="caption" tone="muted">
            {t('kitchen.printerHint')}
          </Text>
        </View>
      ) : null}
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
      <View ref={searchRef} collapsable={false} style={styles.group}>
        <TextField label={t('kitchen.products')} value={search} onChangeText={setSearch} placeholder={t('kitchen.searchProduct')} />
        <Text variant="caption" tone="muted">
          {t('kitchen.productsHint')}
        </Text>
        {search.trim() && found.length === 0 ? <EmptyNote>{t('kitchen.noProductsFound')}</EmptyNote> : null}
        {found.map(({ id, name: product }) => {
          const other = stations.find((s) => s.id !== station?.id && s.itemIds.includes(id))
          return (
            <Button
              key={id}
              variant="outline"
              size="sm"
              icon={Plus}
              label={other ? `${product} (${t('kitchen.currentlyAt', { station: other.name })})` : product}
              onPress={() => {
                setItemIds((ids) => [...ids, id])
                setSearch('')
              }}
            />
          )
        })}
        {itemIds.map((id) => {
          const product = products.find((p) => p.id === id)?.name ?? '—'
          return (
            <View key={id} style={styles.product}>
              <Text style={styles.productName} numberOfLines={1}>
                {product}
              </Text>
              <IconButton icon={X} label={t('kitchen.removeProduct', { name: product })} onPress={() => setItemIds((ids) => ids.filter((i) => i !== id))} />
            </View>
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
  group: { gap: theme.space.sm },
  product: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  productName: { flex: 1, minWidth: 0 },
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
