export default {
  title: 'Integraciones',
  subtitle: 'Conecta servicios de terceros, agrupados por país',
  back: 'Regresar',
  countries: {
    mexico: 'México',
  },
  mexico: {
    subtitle: 'Integraciones disponibles para negocios en México',
  },
  status: {
    active: 'Activa',
    inactive: 'Inactiva',
    notConfigured: 'Sin configurar',
  },
  facturama: {
    name: 'Facturama',
    description: 'Facturación electrónica (CFDI) para México',
    setupTitle: 'Configurar Facturama',
    editTitle: 'Editar conexión de Facturama',
    accountInfo: {
      location: 'Sucursal',
      status: 'Estado',
      environment: 'Entorno',
      sandbox: 'Sandbox',
      production: 'Producción',
      expeditionPlace: 'Lugar de expedición',
      edit: 'Editar',
    },
    devices: {
      title: 'Dispositivos que usan esta cuenta',
      none: 'Aún no hay dispositivos vinculados',
      noLocation: 'Sin sucursal asignada',
    },
  },
  rappi: {
    name: 'Rappi',
    description: 'Recibe y administra pedidos de Rappi',
    setupTitle: 'Configurar Rappi',
    editTitle: 'Editar conexión de Rappi',
    addConnection: 'Agregar sucursal',
    noConnections: 'Ninguna sucursal conectada a Rappi todavía',
    connectionsCount_one: '{{count}} sucursal conectada',
    connectionsCount_other: '{{count}} sucursales conectadas',
  },
}
