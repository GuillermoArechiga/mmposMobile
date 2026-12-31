export default {
  stock: {
    roleDenied: 'Your role cannot receive goods or count stock. An administrator can turn it on in Users › Permissions.',
    untracked: 'Inventory tracking is off for this product: selling it takes nothing from this count. Turn it on from the main device.',
    retry: 'Try again',
    checkBeforeRetry: 'No answer came back. Check the current stock before saving again.'
  },
  gate: {
    connecting: 'Connecting to the main device…',
    notSignedInTitle: 'The main device is signed out',
    notSignedInBody: 'Sign in on the main POS to sell from this phone.',
    noLocationTitle: 'The main has no location',
    noLocationBody: 'Assign a location to the main POS in Settings → Device.',
    unreachableHint: 'Check that the main POS is open and on the same Wi-Fi network. If its address changed, it is found again by itself in a few seconds.',
    mainAddress: 'Main device address: {{address}}',
    retry: 'Retry',
    unlink: 'Unlink this phone',
    unlinkHint: 'You will need a new PIN to link it again.',
    unlinkConfirmTitle: 'Unlink this phone?',
    unlinkConfirmBody: 'To sell again you will need a new PIN from the main device.',
    switchFailedTitle: 'Could not open this screen',
    switchFailedBody: 'Update the main POS and try again, or unlink this phone from the ⋮ menu and link it again.'
  },
  lock: {
    title: 'Enter your PIN',
    idle: 'Locked after inactivity.',
    main: 'The session ended. Enter your PIN again.',
    clear: 'Clear all',
    deleteDigit: 'Delete digit',
    checking: 'Checking…'
  },
  bar: {
    lock: 'Lock',
    options: 'Options',
    mainMenuHint: 'Change what this phone is used for. It stays linked.',
    offline: 'No connection to the main device. Retrying…'
  },
  shift: {
    closedTitle: 'Shift closed',
    cannotOpen: 'Your role cannot open a shift. Ask an administrator or a manager to open it.',
    openTitle: 'Open shift',
    openingCash: 'Starting cash',
    openingCashHint: 'Count the cash the drawer starts with.',
    start: 'Open'
  },
  tables: {
    kitchen: {
      ready: 'Ready',
      preparing: 'Preparing',
      pending: 'Not started',
      delivered: 'Delivered',
      readyCount_one: '{{count}} ready',
      readyCount_other: '{{count}} ready',
      preparingCount: '{{count}} preparing',
      pendingCount: '{{count}} not started',
      deliveredCount_one: '{{count}} delivered',
      deliveredCount_other: '{{count}} delivered',
      deliver: 'Deliver',
      deliverAll: 'Deliver all that is ready ({{total}})'
    },
    title: 'Tables',
    noArea: 'No area',
    empty: 'There are no active tables at this location.',
    summary: '{{taken}} of {{total}} occupied',
    areaFree_one: '{{count}} free',
    areaFree_other: '{{count}} free',
    areaFull: 'Full',
    all: 'All',
    pendingShort: 'Pending',
    none: 'No tables with this status.',
    showAll: 'Show all',
    pending: 'Pending orders',
    noPending: 'No pending orders.',
    manage: 'Edit tables',
    status: {
      FREE: 'Free',
      OCCUPIED: 'Occupied',
      HOLD: 'On hold',
      BILLING: 'Bill'
    }
  },
  menu: {
    search: 'Search products…',
    all: 'All',
    empty: 'No products',
    scan: 'Scan code',
    optionsCount_one: '{{count}} option',
    optionsCount_other: '{{count}} options',
    extras: 'Extras',
    variablePrice: 'Variable price',
    onOrder_one: '{{count}} on the order',
    onOrder_other: '{{count}} on the order'
  },
  options: {
    variation: 'Variation',
    modifiers: 'Modifiers',
    add: 'Add · {{total}}',
    chooseVariation: 'Choose a variation.'
  },
  weight: {
    title: 'Sold by weight',
    grams: 'Grams',
    amount: 'Amount',
    perKg: '{{price}} per kg',
    result: '{{kg}} kg · {{total}}',
    add: 'Add',
    invalid: 'Enter a valid quantity.',
    scanned: 'That value looks like a scanned barcode. Check it and try again.'
  },
  price: {
    title: 'Price',
    label: 'Sale price',
    invalid: 'Enter a valid price.'
  },
  ticket: {
    sent: 'Sent to the kitchen or bar',
    partlySent: '{{sent}} of {{total}} sent',
    empty: 'Add products from the menu.',
    emptyShort: 'No products yet',
    noLongerOpen: 'This order is no longer open.',
    items_one: '{{count}} item',
    items_other: '{{count}} items',
    subtotal: 'Subtotal',
    tax: 'Tax',
    discount: 'Discount',
    total: 'Total',
    paid: 'Paid',
    due: 'Due',
    viewOrder: 'View order',
    locked: 'Order locked. Only managers or administrators can make changes.',
    readyToPay: 'Ready to pay',
    stockOut: 'Out of stock',
    stockLeft: '{{quantity}} in stock',
    decrease: 'Remove one',
    increase: 'Add one',
    remove: 'Remove'
  },
  actions: {
    closeOrder: 'Close order',
    kitchen: 'Kitchen',
    hold: 'Hold',
    bill: 'Request bill',
    reprintBill: 'Reprint bill',
    split: 'Split',
    pay: 'Pay',
    payAmount: 'Pay {{amount}}',
    chargeAmount: 'Charge {{amount}}',
    cannotCharge: 'Your role cannot charge',
    discount: 'Discount',
    cancel: 'Cancel order',
    tables: 'Tables'
  },
  toast: {
    kitchen: 'Sent to the kitchen',
    kitchenNotPrinted: 'Not printed on: {{printers}}. Check the printer and press Kitchen again.',
    held: 'Order on hold',
    bill: 'Bill requested',
    reprinted: 'Bill reprinted',
    paid: 'Paid',
    canceled: 'Order canceled'
  },
  bill: {
    title: 'Request the bill?',
    body: 'This locks the order for payment and prints the bill. Continue only when the table is ready.'
  },
  pay: {
    title: 'Charge',
    due: 'Due',
    amount: 'Amount to charge',
    change: 'Change',
    split: 'Split into parts',
    ways: '{{count}} parts',
    paidOf: 'Paid {{paid}} of {{total}}',
    mix: 'Mixed payment',
    splitBill: 'Split bill',
    splitWays: 'Split between',
    even: 'Even split',
    byItem: 'By item',
    byAmount: 'By amount',
    person: 'Person {{number}}',
    guest: 'Guest {{number}}',
    whoPays: 'Who pays for each item?',
    capped: 'At most {{amount}} will be charged, what is left to pay.',
    customerPays: 'Customer pays',
    confirm: 'Confirm payment',
    remaining: 'Remaining',
    fill: 'Fill remaining',
    over: 'The total is above the order amount',
    noMethods: 'No payment methods are on. Turn them on in Settings.',
    methods: {
      CASH: 'Cash',
      CARD: 'Card',
      WALLET: 'Wallet',
      ONLINE: 'Online',
      OTHER: 'Other'
    }
  },
  discount: {
    title: 'Discount',
    percent: 'Percent',
    amount: 'Amount',
    apply: 'Apply',
    remove: 'Remove discount',
    after: 'Total with discount'
  },
  cancel: {
    title: 'Cancel order',
    subtitle: 'This action cannot be undone. The order will be voided and excluded from sales.',
    order: 'Order',
    table: 'Table',
    items: 'Items',
    total: 'Total',
    reason: 'Reason for cancellation',
    reasonPlaceholder: 'e.g. Customer changed mind, item unavailable…',
    reasonCount: '{{typed}}/{{min}} characters minimum',
    confirm: 'Confirm cancellation',
    keep: 'Back'
  },
  priceCheck: {
    title: 'Check price',
    hint: 'Only shows the price. Nothing is added to a sale.',
    variablePrice: 'Price set at the sale',
    taxIncluded: 'Prices shown include tax.',
    notFound: 'No product matches.'
  },
  activity: {
    ready: 'Ready — tap to scan',
    selling: 'Sale in progress — tap to scan',
    paying: 'Charging the sale',
    price: 'Checking a price',
    search: 'Searching a product',
    held: 'Choosing a held sale',
    notFound: 'Product not found — tap to scan again'
  },
  retail: {
    title: 'Sale',
    scanOrSearch: 'Scan or search a product',
    heldTitle: 'Held sales',
    unfinished: 'Not finished, from another device',
    heldEmpty: 'No sales on hold.',
    notFound: 'There is no product with that code.',
    search: 'Search a product',
    empty: 'No products added. Scan or search one to start the sale.',
    searchHint: 'Products you search appear here.'
  },
  photos: {
    show: 'Show photos in the menu',
    showHint: 'Only changes this device.'
  },
  newPin: {
    choose: 'Choose a 4-digit PIN',
    repeat: 'Type it again',
    mismatch: 'The PINs do not match. Start again.',
    ownTitle: 'Create your own PIN',
    ownBody: '0000 is the PIN every administrator starts with. Choose your own so nobody else can use it and your sales carry your name.',
    whoAreYou: 'Who are you?'
  }
}
