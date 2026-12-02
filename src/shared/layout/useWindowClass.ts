import { useWindowDimensions } from 'react-native'
import { theme } from '../theme/theme'
import { gutterFor, hasSidebar, isSplit, windowClassFor, type WindowClass } from './windowClass.ts'

export type WindowInfo = {
  width: number
  height: number
  windowClass: WindowClass
  isCompact: boolean
  /** Page margin for this screen size. */
  gutter: number
  /** The admin menu is a permanent sidebar. */
  sidebar: boolean
  /** The POS shows the menu and the ticket side by side. */
  split: boolean
  landscape: boolean
}

/** The screen as the layout sees it: updates on rotation, split view and window resize (iPad multitasking, Android). */
export function useWindowClass(): WindowInfo {
  const { width, height } = useWindowDimensions()
  const windowClass = windowClassFor(width)
  return {
    width,
    height,
    windowClass,
    isCompact: windowClass === 'compact',
    gutter: gutterFor(windowClass, theme.gutter),
    sidebar: hasSidebar(width),
    split: isSplit(width),
    landscape: width > height
  }
}
