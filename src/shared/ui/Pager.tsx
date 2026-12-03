import { useTranslation } from 'react-i18next'
import { StepperBar } from './StepperBar'

type Props = {
  page: number
  pages: number
  /** "Page 2 of 7". */
  label: string
  /** What is being paged ("48 products"). */
  caption?: string
  onSelect: (page: number) => void
  disabled?: boolean
}

/** Previous / next around "Page 2 of 7" and the total. Hidden with a single page. */
export function Pager({ page, pages, label, caption, onSelect, disabled }: Props) {
  const { t } = useTranslation('common')
  if (pages <= 1) return null
  return (
    <StepperBar
      label={label}
      caption={caption}
      onPrev={() => onSelect(page - 1)}
      onNext={() => onSelect(page + 1)}
      prevLabel={t('previous')}
      nextLabel={t('next')}
      canPrev={!disabled && page > 1}
      canNext={!disabled && page < pages}
    />
  )
}
