export default {
  title: 'Cocina',
  columns: { PENDING: 'Pendientes', IN_PROGRESS: 'En preparación', READY: 'Listos' },
  tabs: { PENDING: 'Pendientes', IN_PROGRESS: 'Preparando', READY: 'Listos' },
  status: { PENDING: 'Pendiente', IN_PROGRESS: 'En preparación', READY: 'Listo' },
  order: 'Orden',
  orderedAt: 'Pedido a las {{time}}',
  longestWait: 'Mayor espera: {{time}}',
  noItems: 'Sin artículos',
  empty: 'Sin órdenes pendientes',
  emptyColumn: { PENDING: 'No hay órdenes por empezar.', IN_PROGRESS: 'Nada en preparación.', READY: 'Nada por entregar.' },
  steps: { start: 'Empezar a preparar', ready: 'Listo', oneReady: 'Uno listo', deliver: 'Entregado', undo: 'Regresar a la columna anterior' },
  notStarted: 'por empezar',
  preparing: 'Prepara {{name}}',
  gone: 'Esa orden ya salió de la cocina.',
  live: 'Conectado a {{main}}',
  offline: 'Sin conexión con el principal. Reintentando…',
  updated: 'Actualizado {{time}}',
  station: {
    title: '¿Qué estación muestra esta pantalla?',
    hint: 'Puedes cambiarla después desde el menú ⋮.',
    all: 'Toda la cocina',
    allHint: 'Todas las órdenes, de todas las estaciones.',
    change: 'Cambiar estación',
    current: 'Estación: {{name}}'
  },
  retailTitle: 'La cocina es para restaurantes',
  retailBody: 'El POS principal es de tienda, así que no tiene cocina. Elige otra opción en el menú principal; este celular sigue vinculado.'
}
