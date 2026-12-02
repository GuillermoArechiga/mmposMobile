export default {
  title: 'Cocina',
  columns: { PENDING: 'Pendientes', IN_PROGRESS: 'En preparación' },
  status: { PENDING: 'Pendiente', IN_PROGRESS: 'En preparación' },
  order: 'Orden',
  orderedAt: 'Pedido a las {{time}}',
  longestWait: 'Mayor espera: {{time}}',
  noItems: 'Sin artículos',
  empty: 'Sin órdenes pendientes',
  emptyColumn: 'Nada aquí',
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
  assign: {
    take: 'Tomar orden',
    release: 'Soltar',
    preparing: 'Prepara {{name}}',
    takeTitle: 'Tomar {{order}}',
    releaseTitle: 'Soltar {{order}}',
    enterPin: 'Escribe tu PIN de cocina',
    errors: {
      invalidPin: 'PIN incorrecto.',
      pinLocked: 'Demasiados intentos. Espera un minuto.',
      roleNotAllowed: 'Solo el personal de cocina (chef o ayudante) puede tomar órdenes.',
      alreadyAssigned: 'Ya la tiene {{name}}. Solo el chef puede quitársela.',
      notYours: 'La tiene {{name}}. Solo esa persona o el chef puede soltarla.',
      gone: 'Esa orden ya salió de la cocina.',
      generic: 'No se pudo. Intenta de nuevo.'
    }
  },
  retailTitle: 'La cocina es para restaurantes',
  retailBody: 'El POS principal es de tipo tienda, así que no tiene cocina. Cambia de modo o conéctate a un POS de restaurante.'
}
