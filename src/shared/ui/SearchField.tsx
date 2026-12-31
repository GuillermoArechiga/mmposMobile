import type { ComponentProps } from 'react'
import { Search } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TextField } from './TextField'

type Props = Omit<ComponentProps<typeof TextField>, 'value' | 'onChangeText' | 'icon' | 'onClear' | 'clearLabel'> & { value: string; onChangeText: (text: string) => void }

/** The search box of every list: the magnifier, the × that empties it, and a keyboard that corrects nothing (codes and names). */
export function SearchField({ value, onChangeText, ...rest }: Props) {
  const { t } = useTranslation('common')
  return <TextField icon={Search} value={value} onChangeText={onChangeText} onClear={() => onChangeText('')} clearLabel={t('clearSearch')} autoCapitalize="none" autoCorrect={false} returnKeyType="search" {...rest} />
}
