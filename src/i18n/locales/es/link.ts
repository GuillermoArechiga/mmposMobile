export default {
  title: 'Vincular con el dispositivo principal',
  subtitle: 'Este equipo muestra los datos del negocio desde el dispositivo principal, por la red local.',
  steps:
    'En el dispositivo principal abre Configuración → Dispositivo, elige «Manager (celular)» y genera el PIN.',
  addressLabel: 'Dirección del principal',
  addressHint: 'Ej. 192.168.0.232',
  pinLabel: 'PIN de vinculación (6 dígitos)',
  deviceNameLabel: 'Nombre de este equipo',
  connect: 'Vincular',
  connecting: 'Conectando…',
  invalidAddress: 'Escribe la dirección IP del dispositivo principal.',
  invalidDeviceName: 'Ponle un nombre a este dispositivo.',
  invalidPinFormat: 'El PIN tiene 6 dígitos.',
  revokedTitle: 'Este equipo fue desvinculado',
  revokedBody:
    'El dispositivo principal ya no lo reconoce. Genera un PIN nuevo allá y vincúlalo de nuevo.'
}
