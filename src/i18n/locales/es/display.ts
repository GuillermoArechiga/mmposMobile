export default {
  title: 'Pantalla secundaria',
  picker: {
    title: 'Elige qué mostrará esta pantalla',
    hint: 'Puedes cambiarla después desde el menú ⋮.',
    customer: { title: 'Pantalla del cliente', description: 'Muestra al cliente su cuenta mientras se arma, lo que paga y el cambio.' },
    summary: { title: 'Resumen del POS', description: 'Para el personal: el turno, sus ventas y las más recientes.' }
  },
  restaurantTitle: 'La pantalla secundaria no se usa en restaurantes',
  restaurantBody: 'El POS principal es de restaurante. Elige otra opción en el menú principal; este celular sigue vinculado.',
  changeScreen: 'Cambiar pantalla',
  offline: 'Sin conexión con el principal. Reintentando…',
  customer: {
    welcome: '¡Bienvenido!',
    idleHint: 'Tu cuenta aparecerá aquí.',
    thanks: '¡Gracias por tu compra!',
    subtotal: 'Subtotal',
    discount: 'Descuento',
    tax: 'Impuesto',
    total: 'Total',
    toPay: 'Por pagar',
    received: 'Recibido',
    change: 'Cambio'
  },
  summary: {
    title: 'Resumen del POS',
    shiftOpen: 'Turno abierto',
    shiftSales: 'Ventas del turno',
    salesCount_one: '{{count}} venta',
    salesCount_other: '{{count}} ventas',
    recentSales: 'Últimas ventas',
    noSales: 'Sin ventas en este turno',
    sale: 'Venta',
    noShift: 'Sin turno abierto',
    active: 'Órdenes activas',
    runningTotal: 'Total en curso',
    empty: 'Sin órdenes activas',
    order: 'Orden',
    items_one: '{{count}} artículo',
    items_other: '{{count}} artículos',
    status: { PENDING: 'Pendiente', IN_PROGRESS: 'En preparación', SERVED: 'Servida', BILLING: 'Por cobrar' }
  }
}
