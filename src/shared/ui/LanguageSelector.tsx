import { SegmentedControl } from './SegmentedControl'

type Option<T extends string> = { code: T; nativeName: string }

/** Language switch shown on the main screen and in settings (presentational: the caller owns the state). */
export function LanguageSelector<T extends string>({
  languages,
  value,
  onChange
}: {
  languages: readonly Option<T>[]
  value: T
  onChange: (code: T) => void
}) {
  return (
    <SegmentedControl
      options={languages.map((l) => ({ value: l.code, label: l.nativeName }))}
      value={value}
      onChange={onChange}
    />
  )
}
