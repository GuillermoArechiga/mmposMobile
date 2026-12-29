import { StyleSheet, View } from 'react-native'
import { ArrowUpRight, BarChart3, Boxes, Package, PackagePlus, Settings, ShoppingCart, WalletCards, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { GradientFill } from '@/shared/ui/GradientFill'
import { Text } from '@/shared/ui/Text'
import type { MainCard } from '../domain/mainMenu'

const ICONS: Record<string, LucideIcon> = {
  sell: ShoppingCart,
  shift: WalletCards,
  receive: PackagePlus,
  items: Package,
  inventory: Boxes,
  reports: BarChart3,
  settings: Settings
}

/** One section of the dashboard (the desktop's ModuleTile). */
export function ModuleCard({ card, onPress }: { card: MainCard; onPress: () => void }) {
  const { t } = useTranslation('mainAdmin')
  const Icon = ICONS[card.screen]
  const name = t(card.label)
  const description = t(`desc.${card.card.description}`)
  return (
    <Card large onPress={onPress} accessibilityLabel={`${name}. ${description}`} style={styles.card}>
      <View style={styles.top}>
        <View style={styles.icon}>
          <GradientFill {...theme.color.module[card.card.colors]} />
          <Icon size={22} color={theme.color.on.primary} />
        </View>
        <ArrowUpRight size={18} color={theme.color.textFaint} />
      </View>
      <View style={styles.words}>
        <Text variant="heading">{name}</Text>
        <Text variant="caption" tone="subtle">
          {description}
        </Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: theme.radius.hero },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between'
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  words: { gap: theme.space.xs, paddingTop: theme.space.lg }
})
