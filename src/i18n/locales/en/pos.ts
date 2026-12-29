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
    unlinkConfirmTitle: 'Unlink this phone?',
    unlinkConfirmBody: 'To sell again you will need a new PIN from the main device.',
    changeMode: 'Change mode',
    switchFailedTitle: 'Could not change mode',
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
    offline: 'No connection to the main device. Retrying…'
  },
  shift: {
    closedTitle: 'Shift closed',
    cannotOpen: 'Your role cannot open a shift. Ask an administrator or a manager to open it.',
    openTitle: 'Open shift',
    openBody: 'There is no open shift at this location. Count the starting cash in the drawer.',
    openingCash: 'Starting cash',
    open: 'Open shift',
    invalid: 'Enter a valid amount.'
  },
  tables: {
    title: 'Tables',
    noArea: 'No area',
    empty: 'There are no active tables at this location.',
    summary: '{{free}} free of {{total}}',
    none: 'No tables with this status.',
    showAll: 'Show all',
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
    invalid: 'Enter a valid quantity.'
  },
  price: {
    title: 'Price',
    label: 'Sale price',
    invalid: 'Enter a valid price.'
  },
  ticket: {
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
    locked: 'Bill requested: only a manager can change the order.',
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
    charge: 'Charge',
    discount: 'Discount',
    cancel: 'Cancel order',
    tables: 'Tables'
  },
  toast: {
    kitchen: 'Sent to the kitchen',
    held: 'Order on hold',
    bill: 'Bill requested',
    paid: 'Paid',
    canceled: 'Order canceled'
  },
  pay: {
    title: 'Charge',
    due: 'Due',
    amount: 'Amount to charge',
    tendered: 'Cash received',
    change: 'Change',
    charge: 'Charge {{amount}}',
    split: 'Split into parts',
    ways: '{{count}} parts',
    paidOf: 'Paid {{paid}} of {{total}}',
    amountInvalid: 'The amount must be above 0 and no more than what is left.',
    tenderedShort: 'The cash received is not enough.',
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
    invalid: 'Invalid discount.'
  },
  cancel: {
    title: 'Cancel order',
    reason: 'Reason',
    reasonHint: 'At least 5 characters.',
    confirm: 'Cancel order',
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
