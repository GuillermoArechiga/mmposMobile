export default {
  title: 'Kitchen',
  columns: { PENDING: 'Pending', IN_PROGRESS: 'In progress' },
  status: { PENDING: 'Pending', IN_PROGRESS: 'In progress' },
  order: 'Order',
  orderedAt: 'Ordered at {{time}}',
  longestWait: 'Longest wait: {{time}}',
  noItems: 'No items',
  empty: 'No pending orders',
  emptyColumn: 'Nothing here',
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
    take: 'Take order',
    release: 'Let go',
    preparing: '{{name}} is on it',
    takeTitle: 'Take {{order}}',
    releaseTitle: 'Let go of {{order}}',
    enterPin: 'Enter your kitchen PIN',
    errors: {
      invalidPin: 'Wrong PIN.',
      pinLocked: 'Too many tries. Wait a minute.',
      roleNotAllowed: 'Only kitchen staff (chef or helper) can take orders.',
      alreadyAssigned: '{{name}} already has it. Only the chef can take it from them.',
      notYours: '{{name}} has it. Only that person or the chef can let go of it.',
      gone: 'That order has already left the kitchen.',
      generic: 'That did not work. Try again.'
    }
  },
  retailTitle: 'The kitchen is for restaurants',
  retailBody: 'The main POS is a retail one, so it has no kitchen. Change mode or connect to a restaurant POS.'
}
