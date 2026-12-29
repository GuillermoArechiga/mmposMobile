/** What the ticket designer offers for each ticket (the desktop's TicketDesignEditor.jsx). */
export type PosType = 'RESTAURANT' | 'RETAIL'
export const TICKET_KINDS = ['kitchen', 'bar', 'product', 'final', 'pre_check', 'shift_close'] as const
export type TicketKind = (typeof TICKET_KINDS)[number]

export const DESIGN_TOGGLES = ['showAddress', 'showPhone', 'showOrderNumber', 'showDate', 'showTableName', 'showStaffName', 'showItemNotes', 'showDiscount', 'showTax', 'showPaymentMethod'] as const
export type DesignToggle = (typeof DESIGN_TOGGLES)[number]
export type TicketDesign = Record<DesignToggle, boolean> & { headerText: string; footerText: string }

export type TicketStyle = { spacing: 'normal' | 'relaxed' | 'loose'; size: 'normal' | 'large'; font: 'mono' | 'sans' }

/** Kitchen, bar and the bill before paying only exist with tables; product labels only in a shop. */
const KINDS: Record<PosType, readonly TicketKind[]> = {
  RESTAURANT: ['kitchen', 'bar', 'final', 'pre_check', 'shift_close'],
  RETAIL: ['product', 'final', 'shift_close']
}
export const kindsFor = (posType: PosType): readonly TicketKind[] => KINDS[posType]

export type DesignSection = { id: 'header' | 'order' | 'items' | 'totals' | 'footer'; toggles: readonly DesignToggle[] }

const ORDER = ['showOrderNumber', 'showDate', 'showTableName', 'showStaffName'] as const
const section = (id: DesignSection['id'], ...toggles: DesignToggle[]): DesignSection => ({ id, toggles })
const header = section('header', 'showAddress', 'showPhone')
const footer = section('footer')
const STATION = [header, section('order', ...ORDER), section('items', 'showItemNotes'), footer]

const SECTIONS: Record<TicketKind, readonly DesignSection[]> = {
  kitchen: STATION,
  bar: STATION,
  product: [section('header')],
  final: [header, section('order', ...ORDER), section('items', 'showItemNotes'), section('totals', 'showDiscount', 'showTax', 'showPaymentMethod'), footer],
  pre_check: [header, section('order', ...ORDER), section('items', 'showItemNotes'), section('totals', 'showDiscount', 'showTax'), footer],
  shift_close: [header, section('order', 'showOrderNumber', 'showDate', 'showStaffName'), section('items', 'showItemNotes'), section('totals', 'showTax'), footer]
}

/** The blocks of a ticket's settings, in order. A shop's sale never has a table. */
export const sectionsFor = (kind: TicketKind, posType: PosType): readonly DesignSection[] =>
  posType === 'RETAIL' ? SECTIONS[kind].map((block) => ({ ...block, toggles: block.toggles.filter((toggle) => toggle !== 'showTableName') })) : SECTIONS[kind]
