export default {
  title: '¿Cómo se usará este dispositivo?',
  subtitle: 'Todos se conectan al dispositivo principal por la red local. Puedes cambiarlo después.',
  language: 'Idioma',
  soonBadge: 'Próximamente',
  modes: {
    manager: {
      title: 'Administrar mi negocio',
      description:
        'Ventas del día, órdenes, turnos, productos e inventario, en vivo desde el dispositivo principal.'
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
  changeMode: 'Cambiar modo'
}
