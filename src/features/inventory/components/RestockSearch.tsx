import { SearchField } from '@/shared/ui/SearchField'
import { useInventoryText } from '../hooks/useInventoryText'
import type { Restock } from '../hooks/useRestock'

/** Finds what to restock: typed, with the camera, or with a barcode reader, whose codes are added straight away. */
export function RestockSearch({ restock }: { restock: Pick<Restock, 'query' | 'setQuery' | 'scan'> }) {
  const { t } = useInventoryText()
  const { query, setQuery, scan } = restock
  return (
    <SearchField
      placeholder={t('restockSearchPlaceholder')}
      value={query}
      onChangeText={setQuery}
      onScan={(code) => void scan(code)}
      // A barcode reader types the code and presses Enter; the next code is read without touching the screen.
      onSubmitEditing={() => void scan(query)}
      forReader
    />
  )
}
