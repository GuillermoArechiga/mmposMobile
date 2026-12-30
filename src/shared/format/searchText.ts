/** Text as people type it in a search: no accents, no capitals ("clasica" finds "Clásica"). */
export const plainText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Whether what was typed is in any of the texts. An empty search matches everything. */
export function matchesSearch(search: string, ...texts: (string | null | undefined)[]): boolean {
  const term = plainText(search.trim())
  return !term || texts.some((text) => text != null && plainText(text).includes(term))
}
