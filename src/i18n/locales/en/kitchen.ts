export default {
  title: 'Kitchen',
  columns: { PENDING: 'Pending', IN_PROGRESS: 'Preparing', READY: 'Ready' },
  tabs: { PENDING: 'Pending', IN_PROGRESS: 'Preparing', READY: 'Ready' },
  status: { PENDING: 'Pending', IN_PROGRESS: 'Preparing', READY: 'Ready' },
  order: 'Order',
  orderedAt: 'Ordered at {{time}}',
  longestWait: 'Longest wait: {{time}}',
  noItems: 'No items',
  empty: 'No pending orders',
  emptyColumn: { PENDING: 'No orders waiting to be started.', IN_PROGRESS: 'Nothing being prepared.', READY: 'Nothing to deliver.' },
  steps: { start: 'Start preparing', ready: 'Ready', oneReady: 'One ready', deliver: 'Delivered', undo: 'Back to the previous column' },
  notStarted: 'not started',
  preparing: '{{name}} is preparing it',
  gone: 'That order already left the kitchen.',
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
  retailTitle: 'The kitchen is for restaurants',
  retailBody: 'The main POS is a retail one, so it has no kitchen. Choose something else in the main menu; this phone stays linked.'
}
