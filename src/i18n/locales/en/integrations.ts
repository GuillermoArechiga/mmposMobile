export default {
  title: 'Integrations',
  subtitle: 'Connect third-party services, grouped by country',
  back: 'Back',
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
    name: 'Facturama',
    description: 'CFDI e-invoicing for Mexico',
    setupTitle: 'Set up Facturama',
    editTitle: 'Edit Facturama connection',
    accountInfo: {
      location: 'Location',
      status: 'Status',
      environment: 'Environment',
      sandbox: 'Sandbox',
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
