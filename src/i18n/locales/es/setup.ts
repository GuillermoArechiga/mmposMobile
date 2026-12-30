export default {
  title: '¿Cómo se usará este dispositivo?',
  subtitle: 'Administra tu negocio desde cualquier lugar con tu cuenta mmPOS, o trabaja junto a tu computadora principal en el mismo Wi-Fi. Puedes cambiarlo cuando quieras desde el menú principal.',
  language: 'Idioma',
  soonBadge: 'Próximamente',
  modes: {
    manager: {
      title: 'Administrar mi negocio',
      description:
        'Inicia sesión con tu cuenta mmPOS: ventas del día, reportes, órdenes, productos e inventario, desde cualquier lugar.'
    },
    main: {
      title: 'POS principal',
      description: 'La caja principal de la sucursal: guarda las ventas en este dispositivo y funciona sin internet. Solo puede haber uno por sucursal.'
    },
    handheld: {
      title: 'POS móvil',
      description: 'Vende desde el celular con los datos del POS principal: mesas y comandas en restaurante, o caja en tienda.'
    },
    inventory: {
      title: 'Inventario rápido',
      description: 'Escanea o busca un producto y agrega existencias o corrige su conteo, directo en el equipo principal.'
    },
    kitchen: {
      title: 'Pantalla de cocina',
      description: 'Para restaurantes: muestra en vivo las órdenes de la cocina: pendientes y en preparación, con el tiempo que llevan esperando.'
    },
    display: {
      title: 'Pantalla secundaria',
      description: 'Para tiendas: muestra al cliente su cuenta y el cambio, o un resumen de las ventas del turno.'
    }
  },
  menuSubtitle: 'Elige qué quieres hacer con este dispositivo.',
  lastUsed: 'Último usado',
  groups: {
    account: 'Con tu cuenta mmPOS',
    main: 'Junto al equipo principal',
    mainReady: 'Cambia de una pantalla a otra cuando quieras, sin otro PIN de enlace.',
    mainToLink: 'Se vincula una sola vez, con un PIN y en el mismo Wi-Fi.'
  },
  account: {
    yours: 'Tu cuenta',
    signedIn: 'Sesión iniciada · {{business}}',
    offline: 'Sesión iniciada, sin conexión a internet',
    logoutTitle: '¿Cerrar sesión?',
    logoutBody: 'Tu cuenta sale de este dispositivo. El enlace con el equipo principal se conserva.'
  }
}
