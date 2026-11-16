// Same list as mmPosWeb (one entry per dialing code; +1 is the US). `lang` is the UI language the login
// switches to when the prefix is picked.
export const PHONE_PREFIXES = [
  { value: '+52', flag: '🇲🇽', iso: 'MX', lang: 'es' },
  { value: '+1', flag: '🇺🇸', iso: 'US', lang: 'en' },
  { value: '+54', flag: '🇦🇷', iso: 'AR', lang: 'es' },
  { value: '+591', flag: '🇧🇴', iso: 'BO', lang: 'es' },
  { value: '+56', flag: '🇨🇱', iso: 'CL', lang: 'es' },
  { value: '+57', flag: '🇨🇴', iso: 'CO', lang: 'es' },
  { value: '+506', flag: '🇨🇷', iso: 'CR', lang: 'es' },
  { value: '+593', flag: '🇪🇨', iso: 'EC', lang: 'es' },
  { value: '+503', flag: '🇸🇻', iso: 'SV', lang: 'es' },
  { value: '+502', flag: '🇬🇹', iso: 'GT', lang: 'es' },
  { value: '+504', flag: '🇭🇳', iso: 'HN', lang: 'es' },
  { value: '+505', flag: '🇳🇮', iso: 'NI', lang: 'es' },
  { value: '+507', flag: '🇵🇦', iso: 'PA', lang: 'es' },
  { value: '+595', flag: '🇵🇾', iso: 'PY', lang: 'es' },
  { value: '+51', flag: '🇵🇪', iso: 'PE', lang: 'es' },
  { value: '+598', flag: '🇺🇾', iso: 'UY', lang: 'es' },
  { value: '+58', flag: '🇻🇪', iso: 'VE', lang: 'es' },
  { value: '+34', flag: '🇪🇸', iso: 'ES', lang: 'es' },
  { value: '+44', flag: '🇬🇧', iso: 'GB', lang: 'en' }
] as const
