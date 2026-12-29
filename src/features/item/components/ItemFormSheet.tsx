import { SheetModal } from '@/shared/ui/SheetModal'
import { useItemsText } from '../hooks/useDesktopItems'
import { ItemForm, type ItemFormProps } from './ItemForm'

/** The cloud console adds and edits a product in a sheet. On a main POS it is a page of its own (ItemsPage). */
export function ItemFormSheet({ target, ...form }: Omit<ItemFormProps, 'target'> & { target: ItemFormProps['target'] | null }) {
  const { t } = useItemsText()
  return (
    <SheetModal visible={target !== null} title={target === 'new' ? t('addProduct') : t('editProduct')} onClose={form.onClose}>
      {target ? <ItemForm key={target === 'new' ? 'new' : target.id} target={target} {...form} /> : null}
    </SheetModal>
  )
}
