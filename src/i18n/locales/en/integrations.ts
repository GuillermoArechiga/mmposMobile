export default {
  title: 'Integrations',
  subtitle: 'Connect third-party services to your business',
  empty: {
    title: 'There are no integrations for your country yet',
    body: 'Integrations are only available for Mexico right now. If your business is in Mexico, choose that country on your location.',
    action: 'Go to Locations',
  },
  countries: {
    mexico: 'Mexico',
  },
  mexico: {
    subtitle: 'Integrations available for businesses in Mexico',
  },
  status: {
    active: 'Active',
    inactive: 'Inactive',
    notConfigured: 'Not configured',
  },
  facturama: {
    name: 'CFDI Express',
    description: 'CFDI e-invoicing for Mexico',
    setupTitle: 'Set up CFDI Express',
    connectionsCount_one: '{{count}} location connected',
    connectionsCount_other: '{{count}} locations connected',
    editTitle: 'Edit CFDI Express connection',
    accountInfo: {
      location: 'Location',
      status: 'Status',
      environment: 'Environment',
      sandbox: 'Test (invoices are not valid)',
      production: 'Production',
      expeditionPlace: 'Expedition place',
      edit: 'Edit',
    },
    devices: {
      title: 'Devices using this account',
      none: 'No paired devices yet',
      noLocation: 'No location assigned',
    },
  },
  rappi: {
    name: 'Rappi',
    description: 'Receive and manage orders from Rappi',
    setupTitle: 'Set up Rappi',
    editTitle: 'Edit Rappi connection',
    addConnection: 'Add location',
    noConnections: 'No locations connected to Rappi yet',
    connectionsCount_one: '{{count}} location connected',
    connectionsCount_other: '{{count}} locations connected',
  },
}
