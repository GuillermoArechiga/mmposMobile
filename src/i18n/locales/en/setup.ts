export default {
  title: 'How will this device be used?',
  subtitle: 'Every mode connects to the main device over the local network. You can change it later.',
  language: 'Language',
  soonBadge: 'Coming soon',
  modes: {
    manager: {
      title: 'Manage my business',
      description: "Today's sales, orders, shifts, products and stock, live from the main device."
    },
    handheld: {
      title: 'Mobile POS',
      description: "Sell from the phone with the main POS's data: tables and orders in a restaurant, or a till in a store."
    },
    kitchen: {
      title: 'Kitchen display',
      description: 'Shows the kitchen orders live: pending and in progress, with how long each has waited.'
    },
    display: {
      title: 'Second display',
      description: 'Show customers their bill and change, or a summary of orders and tables.'
    }
  },
  comingSoon: {
    title: 'Under construction',
    handheld: 'Coming later: taking orders at the table.',
    kitchen: 'Coming later: an order board with "mark ready".',
    display: 'Coming later: customer display and POS summary.'
  },
  changeMode: 'Change mode'
}
