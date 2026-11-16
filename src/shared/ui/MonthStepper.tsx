import { StepperBar } from './StepperBar'

/** First letter up only: "noviembre de 2026" → "Noviembre de 2026" (CSS-style capitalize would give "De"). */
export const capitalizeFirst = (text: string): string => (text ? text[0].toLocaleUpperCase() + text.slice(1) : text)

/** ‹ November 2026 › : steps one month at a time. `label` is already formatted for the language. */
export function MonthStepper({ label, onPrev, onNext, prevLabel, nextLabel, disabled }: { label: string; onPrev: () => void; onNext: () => void; prevLabel: string; nextLabel: string; disabled?: boolean }) {
  return <StepperBar label={capitalizeFirst(label)} onPrev={onPrev} onNext={onNext} prevLabel={prevLabel} nextLabel={nextLabel} canPrev={!disabled} canNext={!disabled} />
}
