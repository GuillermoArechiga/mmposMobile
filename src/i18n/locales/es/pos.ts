export default {
  stock: {
    roleDenied: 'Tu rol no puede recibir mercancía ni contar inventario. Un administrador puede activarlo en Usuarios › Permisos.',
    untracked: 'Este producto tiene el control de inventario apagado: venderlo no descuenta existencias. Actívalo en el equipo principal.',
    retry: 'Reintentar',
    checkBeforeRetry: 'No llegó la respuesta. Revisa las existencias actuales antes de guardar otra vez.'
  },
  gate: {
    connecting: 'Conectando con el dispositivo principal…',
    notSignedInTitle: 'El dispositivo principal no tiene sesión',
    notSignedInBody: 'Inicia sesión en el POS principal para poder vender desde este celular.',
    noLocationTitle: 'El principal no tiene sucursal',
    noLocationBody: 'Asigna una sucursal al POS principal en Configuración → Dispositivo.',
    unreachableHint: 'Revisa que el POS principal esté abierto y en la misma red Wi-Fi. Si cambió su dirección, se vuelve a encontrar solo en unos segundos.',
    mainAddress: 'Dirección del principal: {{address}}',
    retry: 'Reintentar',
    unlink: 'Desvincular este celular',
    unlinkHint: 'Para volver a vincularlo necesitarás un PIN nuevo.',
    unlinkConfirmTitle: '¿Desvincular este celular?',
    unlinkConfirmBody: 'Para volver a vender tendrás que vincularlo con un PIN nuevo del principal.',
    switchFailedTitle: 'No se pudo abrir esta pantalla',
    switchFailedBody: 'Actualiza el POS principal e inténtalo de nuevo, o desvincula este celular desde el menú ⋮ y vincúlalo otra vez.'
  },
  lock: {
    title: 'Ingresa tu PIN',
    idle: 'Se bloqueó por inactividad.',
    main: 'La sesión terminó. Ingresa tu PIN de nuevo.',
    clear: 'Borrar todo',
    deleteDigit: 'Borrar dígito',
    checking: 'Verificando…'
  },
  bar: {
    lock: 'Bloquear',
    options: 'Opciones',
    mainMenuHint: 'Cambia el uso de este celular. Sigue vinculado.',
    offline: 'Sin conexión con el principal. Reintentando…'
  },
  shift: {
    closedTitle: 'Turno cerrado',
    cannotOpen: 'Tu rol no puede abrir turno. Pide a un administrador o gerente que lo abra.',
    openTitle: 'Abrir turno',
    openingCash: 'Efectivo inicial',
    openingCashHint: 'Cuenta el efectivo con el que inicia la caja.',
    start: 'Abrir'
  },
  tables: {
    kitchen: {
      ready: 'Listo',
      preparing: 'En preparación',
      pending: 'Por preparar',
      delivered: 'Entregado',
      readyCount_one: '{{count}} listo',
      readyCount_other: '{{count}} listos',
      preparingCount: '{{count}} en preparación',
      pendingCount: '{{count}} por preparar',
      deliveredCount_one: '{{count}} entregado',
      deliveredCount_other: '{{count}} entregados',
      deliver: 'Entregar',
      deliverAll: 'Entregar todo lo listo ({{total}})'
    },
    title: 'Mesas',
    noArea: 'Sin área',
    empty: 'No hay mesas activas en esta sucursal.',
    summary: '{{taken}} de {{total}} ocupadas',
    areaFree_one: '{{count}} libre',
    areaFree_other: '{{count}} libres',
    areaFull: 'Llena',
    all: 'Todas',
    pendingShort: 'Pendientes',
    none: 'Ninguna mesa con este estado.',
    showAll: 'Ver todas',
    pending: 'Órdenes pendientes',
    noPending: 'Sin órdenes pendientes.',
    manage: 'Editar mesas',
    status: {
      FREE: 'Libre',
      OCCUPIED: 'Ocupada',
      HOLD: 'En espera',
      BILLING: 'Cuenta'
    }
  },
  menu: {
    search: 'Buscar productos…',
    all: 'Todo',
    empty: 'Sin productos',
    scan: 'Escanear código',
    optionsCount_one: '{{count}} opción',
    optionsCount_other: '{{count}} opciones',
    extras: 'Extras',
    variablePrice: 'Precio variable',
    onOrder_one: '{{count}} en la orden',
    onOrder_other: '{{count}} en la orden'
  },
  options: {
    variation: 'Variación',
    modifiers: 'Modificadores',
    add: 'Agregar · {{total}}',
    chooseVariation: 'Elige una variación.'
  },
  weight: {
    title: 'Venta por peso',
    grams: 'Gramos',
    amount: 'Importe',
    perKg: '{{price}} por kg',
    result: '{{kg}} kg · {{total}}',
    add: 'Agregar',
    invalid: 'Escribe una cantidad válida.',
    scanned: 'Ese valor parece un código de barras escaneado. Revisa el dato e inténtalo de nuevo.'
  },
  price: {
    title: 'Precio',
    label: 'Precio de venta',
    invalid: 'Escribe un precio válido.'
  },
  ticket: {
    sent: 'Enviado a cocina o barra',
    partlySent: 'Enviados {{sent}} de {{total}}',
    empty: 'Agrega productos desde el menú.',
    emptyShort: 'Aún sin productos',
    noLongerOpen: 'Esta orden ya no está abierta.',
    items_one: '{{count}} producto',
    items_other: '{{count}} productos',
    subtotal: 'Subtotal',
    tax: 'Impuesto',
    discount: 'Descuento',
    total: 'Total',
    paid: 'Pagado',
    due: 'Por cobrar',
    viewOrder: 'Ver orden',
    locked: 'Orden bloqueada. Solo gerentes o administradores pueden hacer cambios.',
    readyToPay: 'Lista para pagar',
    stockOut: 'Sin stock',
    stockLeft: '{{quantity}} en stock',
    decrease: 'Quitar uno',
    increase: 'Agregar uno',
    remove: 'Quitar'
  },
  actions: {
    closeOrder: 'Cerrar orden',
    kitchen: 'Cocina',
    hold: 'En espera',
    bill: 'Pedir cuenta',
    reprintBill: 'Reimprimir cuenta',
    split: 'Dividir',
    pay: 'Cobrar',
    payAmount: 'Cobrar {{amount}}',
    chargeAmount: 'Cobrar {{amount}}',
    cannotCharge: 'Tu rol no puede cobrar',
    discount: 'Descuento',
    cancel: 'Cancelar orden',
    tables: 'Mesas'
  },
  toast: {
    kitchen: 'Enviado a cocina',
    kitchenNotPrinted: 'No se imprimió en: {{printers}}. Revisa la impresora y presiona Cocina otra vez.',
    held: 'Orden en espera',
    bill: 'Cuenta solicitada',
    reprinted: 'Cuenta reimpresa',
    paid: 'Pagado',
    canceled: 'Orden cancelada'
  },
  bill: {
    title: '¿Pedir cuenta?',
    body: 'Esto bloqueará la orden para cobro e imprimirá la cuenta. Continúa solo cuando la mesa esté lista.'
  },
  pay: {
    title: 'Cobrar',
    due: 'Por cobrar',
    amount: 'Monto a cobrar',
    change: 'Cambio',
    split: 'Dividir en partes',
    ways: '{{count}} partes',
    paidOf: 'Pagado {{paid}} de {{total}}',
    mix: 'Pago mixto',
    splitBill: 'Dividir cuenta',
    splitWays: 'Dividir entre',
    even: 'División equitativa',
    byItem: 'Por artículo',
    byAmount: 'Por monto',
    person: 'Persona {{number}}',
    guest: 'Invitado {{number}}',
    whoPays: '¿Quién paga cada artículo?',
    capped: 'Se cobrará como máximo {{amount}}, lo que falta por pagar.',
    customerPays: 'El cliente paga',
    confirm: 'Confirmar pago',
    remaining: 'Restante',
    fill: 'Llenar restante',
    over: 'El total supera el monto de la orden',
    noMethods: 'No hay formas de pago activas. Actívalas en Configuración.',
    methods: {
      CASH: 'Efectivo',
      CARD: 'Tarjeta',
      WALLET: 'Monedero',
      ONLINE: 'En línea',
      OTHER: 'Otro'
    }
  },
  discount: {
    title: 'Descuento',
    percent: 'Porcentaje',
    amount: 'Monto',
    apply: 'Aplicar',
    remove: 'Quitar descuento',
    after: 'Total con descuento'
  },
  cancel: {
    title: 'Cancelar orden',
    subtitle: 'Esta acción no se puede deshacer. La orden será anulada y excluida de las ventas.',
    order: 'Orden',
    table: 'Mesa',
    items: 'Artículos',
    total: 'Total',
    reason: 'Motivo de cancelación',
    reasonPlaceholder: 'p. ej. Cliente cambió de opinión, artículo no disponible…',
    reasonCount: '{{typed}}/{{min}} caracteres mínimo',
    confirm: 'Confirmar cancelación',
    keep: 'Volver'
  },
  priceCheck: {
    title: 'Ver precio',
    hint: 'Solo muestra el precio. No se agrega nada a una venta.',
    variablePrice: 'El precio se define al vender',
    taxIncluded: 'Los precios mostrados incluyen impuesto.',
    notFound: 'Ningún producto coincide.'
  },
  activity: {
    ready: 'Listo — toca para escanear',
    selling: 'Venta en curso — toca para escanear',
    paying: 'Cobrando la venta',
    price: 'Consultando un precio',
    search: 'Buscando un producto',
    held: 'Eligiendo una venta en espera',
    notFound: 'Producto no encontrado — toca para reintentar'
  },
  retail: {
    title: 'Venta',
    scanOrSearch: 'Escanea o busca un producto',
    heldTitle: 'En espera',
    unfinished: 'Sin terminar, de otro dispositivo',
    heldEmpty: 'No hay ventas en espera.',
    notFound: 'No hay un producto con ese código.',
    search: 'Busca un producto',
    empty: 'No hay productos agregados. Escanea o busca uno para iniciar la venta.',
    searchHint: 'Aquí aparecen los productos que busques.'
  },
  photos: {
    show: 'Mostrar fotos en el menú',
    showHint: 'Solo cambia este dispositivo.'
  },
  newPin: {
    choose: 'Elige un PIN de 4 dígitos',
    repeat: 'Escríbelo otra vez',
    mismatch: 'Los PIN no coinciden. Empieza de nuevo.',
    ownTitle: 'Crea tu propio PIN',
    ownBody: '0000 es el PIN inicial de todos los administradores. Elige el tuyo para que nadie más lo use y tus ventas lleven tu nombre.',
    whoAreYou: '¿Quién eres?'
  }
}
