import type { ReactNode } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { MAX_FORM_WIDTH, MAX_PAGE_WIDTH, MAX_POS_WIDTH } from '../layout/windowClass.ts'

const MAX = { form: MAX_FORM_WIDTH, page: MAX_PAGE_WIDTH, pos: MAX_POS_WIDTH } as const

/**
 * Keeps content a readable width and centred on a big screen (a tablet would otherwise stretch every form and card
 * across 1000+ dp). On a phone it is simply full width. `form`: settings and sign-in; `page`: admin pages; `pos`:
 * the point of sale, which uses more of the screen.
 */
export function ContentColumn({ children, max = 'page', style }: { children: ReactNode; max?: keyof typeof MAX | number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: '100%', maxWidth: typeof max === 'number' ? max : MAX[max], alignSelf: 'center' }, style]}>{children}</View>
}
