export default {
  title: 'How will this device be used?',
  subtitle: 'Manage your business from anywhere with your mmPOS account, or work next to your main computer on the same Wi-Fi. You can change it any time from the main menu.',
  language: 'Language',
  soonBadge: 'Coming soon',
  modes: {
    manager: {
      title: 'Manage my business',
      description: "Sign in with your mmPOS account: today's sales, reports, orders, products and stock, from anywhere."
    },
    main: {
      title: 'Main POS',
      description: 'The location’s main till: keeps the sales on this device and works without internet. Only one per location.'
    },
    handheld: {
      title: 'Mobile POS',
      description: "Sell from the phone with the main POS's data: tables and orders in a restaurant, or a till in a store."
    },
    inventory: {
      title: 'Quick inventory',
      description: 'Scan or search a product and add stock or correct its count, straight on the main device.'
    },
    kitchen: {
      title: 'Kitchen display',
      description: 'For restaurants: shows the kitchen orders live: pending and in progress, with how long each has waited.'
    },
    display: {
      title: 'Second display',
      description: 'For stores: show customers their bill and change, or a summary of the shift’s sales.'
    }
  },
  menuSubtitle: 'Choose what to do with this device.',
  lastUsed: 'Last used',
  groups: {
    account: 'With your mmPOS account',
    main: 'Next to the main device',
    mainReady: 'Switch between these screens whenever you like, with no new pairing PIN.',
    mainToLink: 'Linked just once, with a PIN and on the same Wi-Fi.'
  },
  account: {
    yours: 'Your account',
    signedIn: 'Signed in · {{business}}',
    offline: 'Signed in, no internet connection',
    logoutTitle: 'Log out?',
    logoutBody: 'Your account leaves this device. The link to the main device is kept.'
  }
}
