export default {
  title: 'Secondary display',
  picker: {
    title: 'Choose what this screen shows',
    hint: 'You can change it later from the ⋮ menu.',
    customer: { title: 'Customer display', description: 'Shows the customer their bill as it is built, what they pay and their change.' },
    summary: { title: 'POS summary', description: 'For staff: the shift, its sales and the latest ones.' }
  },
  restaurantTitle: 'Restaurants do not use the secondary screen',
  restaurantBody: 'The main POS is a restaurant one. Choose something else in the main menu; this phone stays linked.',
  changeScreen: 'Change screen',
  offline: 'Cannot reach the main device. Retrying…',
  customer: {
    welcome: 'Welcome!',
    idleHint: 'Your bill will show up here.',
    thanks: 'Thank you for your purchase!',
    subtotal: 'Subtotal',
    discount: 'Discount',
    tax: 'Tax',
    total: 'Total',
    toPay: 'To pay',
    received: 'Received',
    change: 'Change'
  },
  summary: {
    title: 'POS summary',
    shiftOpen: 'Shift open',
    shiftSales: 'Shift sales',
    salesCount_one: '{{count}} sale',
    salesCount_other: '{{count}} sales',
    recentSales: 'Latest sales',
    noSales: 'No sales in this shift',
    sale: 'Sale',
    noShift: 'No open shift',
    active: 'Active orders',
    runningTotal: 'Running total',
    empty: 'No active orders',
    order: 'Order',
    items_one: '{{count}} item',
    items_other: '{{count}} items',
    status: { PENDING: 'Pending', IN_PROGRESS: 'In progress', SERVED: 'Served', BILLING: 'To pay' }
  }
}
