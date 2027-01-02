type Rules = {
  root: string
  entries: string[]
  alias?: Record<string, string>
  ignore?: string[]
  shared?: string[]
  features?: string[]
  unused?: string[]
  copyLines?: number
  maxLines?: number
  longFiles?: Record<string, number>
}
export function checkArchitecture(rules: Rules): Record<'copies' | 'tooLong' | 'circles' | 'unused' | 'sharedOnFeatures', string[]>
