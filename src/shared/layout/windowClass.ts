// How the app adapts to the screen: phone, small tablet / iPad portrait, large tablet / iPad landscape. Pure (tested
// with node --test); the hook that reads the real window is useWindowClass.ts. The classes follow Material 3 window
// size classes, which also describe iPads well (iPad portrait 744–834 dp = medium, landscape 1024+ = expanded;
// Android 7–8" tablets 600–960, 10"+ landscape 1280).

export type WindowClass = 'compact' | 'medium' | 'expanded'

/** Width (dp) where a phone layout becomes a tablet one. */
export const MEDIUM_MIN = 600
/** Width where the admin menu stops being a drawer and becomes a permanent sidebar. */
export const EXPANDED_MIN = 840
/** Width where the POS shows the menu/products and the ticket side by side instead of a bar + sheet. */
export const SPLIT_MIN = 700

/** Widest a form or settings column grows; pages of cards and tables grow wider. Centred beyond that. */
export const MAX_FORM_WIDTH = 640
export const MAX_PAGE_WIDTH = 1040
/** Widest the POS floor/menu grows (it is a working surface, so it uses more of the screen). */
export const MAX_POS_WIDTH = 1280
export const SIDEBAR_WIDTH = 280
/** Width of the order ticket next to the menu in the split POS. */
export const TICKET_WIDTH = 380

export function windowClassFor(width: number): WindowClass {
  if (!Number.isFinite(width) || width < MEDIUM_MIN) return 'compact'
  return width < EXPANDED_MIN ? 'medium' : 'expanded'
}

/** Page margin: roomier on a tablet. `base` is the phone gutter. */
export function gutterFor(windowClass: WindowClass, base: number): number {
  return windowClass === 'compact' ? base : windowClass === 'medium' ? base + 8 : base + 16
}

/** How many columns of at least `minItem` fit in `width` with `gap` between them (1 ≤ n ≤ max). */
export function columnsFor(width: number, minItem: number, gap: number, max = Infinity): number {
  if (!Number.isFinite(width) || width <= 0 || minItem <= 0) return 1
  const fit = Math.floor((width + gap) / (minItem + gap))
  return Math.max(1, Math.min(max, fit))
}

/** Width of one cell of such a grid (whole pixels, so the last column never wraps by a fraction). */
export function cellWidth(width: number, columns: number, gap: number): number {
  if (columns <= 1) return Math.max(0, Math.floor(width))
  return Math.max(0, Math.floor((width - gap * (columns - 1)) / columns))
}

/** Whether the POS shows the menu and the ticket side by side. */
export const isSplit = (width: number): boolean => Number.isFinite(width) && width >= SPLIT_MIN

/** The admin menu is a permanent sidebar (not a drawer). */
export const hasSidebar = (width: number): boolean => windowClassFor(width) === 'expanded'
