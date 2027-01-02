/** First and last name together; '' when there is neither. */
export const fullName = (person: { name?: string | null; lastName?: string | null } | null | undefined): string =>
  [person?.name, person?.lastName].map((part) => part?.trim()).filter(Boolean).join(' ')
