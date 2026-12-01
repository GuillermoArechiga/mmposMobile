import { StyleSheet, Switch, View } from 'react-native'
import { ArrowRight, Boxes } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import type { StockValues } from '../../domain/itemForm'
import { FormSection, SubHeading } from './FormSection'

type Location = { id: string; name: string }

type Props = {
  tracking: boolean
  onTracking: (on: boolean) => void
  /** A recipe/combo takes stock from its ingredients, so it can never track its own. */
  isCombo: boolean
  /** Adding: starting stock for a single product (variations carry their own, in their cards). */
  create?: { stock: StockValues | null; onStock: (next: StockValues) => void; locations: Location[]; locationId: string | null; onLocation: (id: string) => void; stockError: string | null }
  /** Editing: stock lives in Inventory. */
  onGoToInventory?: () => void
}

/** The web's Inventario card: the on/off switch in the header; starting stock when adding, the way to Inventory when editing. */
export function InventorySection({ tracking, onTracking, isCombo, create, onGoToInventory }: Props) {
  const { t } = useTranslation('items')
  const switchEl = <Switch value={tracking} onValueChange={onTracking} disabled={isCombo} accessibilityLabel={t('form.trackInventory')} trackColor={{ false: theme.color.neutral, true: theme.color.primary }} thumbColor={theme.color.on.primary} />

  if (isCombo) {
    return (
      <FormSection icon={Boxes} title={t('sectionInventory')} right={switchEl}>
        <Text tone="muted">{t('recipes.comboNoOwnStock')}</Text>
      </FormSection>
    )
  }

  if (create) {
    return (
      <FormSection icon={Boxes} title={t('sectionInventory')} right={switchEl}>
        {create.stock ? <SubHeading>{t('initialStockHeading')}</SubHeading> : null}
        {tracking && create.locations.length > 1 ? (
          <SelectField label={t('sectionLocations')} value={create.locationId} placeholder={t('stockNeedsLocation')} options={create.locations.map((l) => ({ value: l.id, label: l.name }))} onChange={create.onLocation} />
        ) : null}
        {create.stock ? <StockFields value={create.stock} onChange={create.onStock} disabled={!tracking} /> : <Text tone="muted">{tracking ? t('hasVariationsHint') : t('trackInventoryHint')}</Text>}
        {create.stockError ? (
          <Text variant="caption" tone="error">
            {create.stockError}
          </Text>
        ) : null}
      </FormSection>
    )
  }

  return (
    <FormSection icon={Boxes} title={t('sectionInventory')} right={switchEl}>
      {tracking ? (
        <>
          <Text tone="secondary">{t('inventoryManagedElsewhere')}</Text>
          {onGoToInventory ? <Button variant="outline" label={t('goToInventory')} iconRight={ArrowRight} onPress={onGoToInventory} block={false} /> : null}
        </>
      ) : (
        <Text tone="muted">{t('trackInventoryHint')}</Text>
      )}
    </FormSection>
  )
}

/** Starting quantity · low-stock alert · max, side by side (short labels when `compact`, in variation cards). */
export function StockFields({ value, onChange, disabled, compact }: { value: StockValues; onChange: (next: StockValues) => void; disabled?: boolean; compact?: boolean }) {
  const { t } = useTranslation('items')
  const set = (patch: Partial<StockValues>) => onChange({ ...value, ...patch })
  return (
    <View style={styles.row}>
      <View style={styles.cell}>
        <TextField label={compact ? t('startingQtyShort') : t('startingQtyLabel')} placeholder="0" value={value.quantity} onChangeText={(quantity) => set({ quantity })} keyboardType="decimal-pad" editable={!disabled} />
      </View>
      <View style={styles.cell}>
        <TextField label={compact ? t('lowStockAlertShort') : t('lowStockAlertLabel')} placeholder="—" value={value.minStock} onChangeText={(minStock) => set({ minStock })} keyboardType="decimal-pad" editable={!disabled} />
      </View>
      <View style={styles.cell}>
        <TextField label={compact ? t('maxStockShort') : t('maxStockLabel')} placeholder="—" value={value.maxStock} onChangeText={(maxStock) => set({ maxStock })} keyboardType="decimal-pad" editable={!disabled} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.space.sm },
  cell: { flex: 1, minWidth: 0 }
})
