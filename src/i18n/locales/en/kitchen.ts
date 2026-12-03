export default {
  title: 'Kitchen',
  columns: { PENDING: 'Pending', IN_PROGRESS: 'In progress' },
  status: { PENDING: 'Pending', IN_PROGRESS: 'In progress' },
  order: 'Order',
  orderedAt: 'Ordered at {{time}}',
  longestWait: 'Longest wait: {{time}}',
  noItems: 'No items',
  empty: 'No pending orders',
  emptyColumn: { PENDING: 'No orders waiting to be started.', IN_PROGRESS: 'Nobody is preparing an order yet.' },
  pendingHint: 'Tap “Start preparing” and enter your PIN.',
  live: 'Connected to {{main}}',
  offline: 'Cannot reach the main device. Retrying…',
  updated: 'Updated {{time}}',
  station: {
    title: 'Which station does this screen show?',
    hint: 'You can change it later from the ⋮ menu.',
    all: 'The whole kitchen',
    allHint: 'Every order, from every station.',
    change: 'Change station',
    current: 'Station: {{name}}'
  },
  assign: {
    take: 'Start preparing',
    release: 'Send back',
    preparing: '{{name}} is on it',
    takeTitle: 'Prepare {{order}}',
    releaseTitle: 'Send {{order}} back to pending',
    enterPin: 'Enter your kitchen PIN',
    errors: {
      invalidPin: 'Wrong PIN.',
      pinLocked: 'Too many tries. Wait a minute.',
      roleNotAllowed: 'Only kitchen staff (chef or helper) can prepare orders.',
      alreadyAssigned: '{{name}} is already preparing it. Only the chef can take it from them.',
      notYours: '{{name}} is preparing it. Only that person or the chef can send it back.',
      gone: 'That order has already left the kitchen.',
      generic: 'That did not work. Try again.'
    }
  },
  retailTitle: 'The kitchen is for restaurants',
  retailBody: 'The main POS is a retail one, so it has no kitchen. Choose another mode; this phone stays linked.'
}
