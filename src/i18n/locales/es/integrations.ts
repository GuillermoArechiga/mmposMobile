export default {
  title: 'Integraciones',
  subtitle: 'Conecta servicios de terceros con tu negocio',
  empty: {
    title: 'Aún no hay integraciones para tu país',
    body: 'Por ahora solo hay integraciones para México. Si tu negocio está en México, elige ese país en tu sucursal.',
    action: 'Ir a Sucursales',
  },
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
    name: 'CFDI Express',
    description: 'Facturación electrónica (CFDI) para México',
    setupTitle: 'Configurar CFDI Express',
    connectionsCount_one: '{{count}} sucursal conectada',
    connectionsCount_other: '{{count}} sucursales conectadas',
    editTitle: 'Editar conexión de CFDI Express',
    accountInfo: {
      location: 'Sucursal',
      status: 'Estado',
      environment: 'Entorno',
      sandbox: 'Pruebas (las facturas no son válidas)',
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
