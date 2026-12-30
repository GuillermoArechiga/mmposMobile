// COPY of mmPosApp/src/shared/searchText.js (npm run engine). Do not edit here.
/** Text as people type it in a search: no accents, no capitals ("clasica" finds "Clásica"). */
export const plainText = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** Whether what was typed is in any of the texts. An empty search matches everything. */
export function matchesSearch(search, ...texts) {
  const term = plainText(search).trim()
  return !term || texts.some((text) => plainText(text).includes(term))
}

const ACCENTED = 'áàâäãåéèêëíìîïóòôöõúùûüñç'

/**
 * The same search for the database, as a pattern for `column GLOB ?`: each letter accepts its accents and capitals.
 * (SQLite's LIKE, NOCASE and lower() only know a to z, and the phone's database cannot add a function of ours.)
 */
export function searchGlob(search) {
  const letters = [...plainText(search).trim()].map((letter) => {
    const same =
      letter + [...ACCENTED].filter((accented) => plainText(accented) === letter).join('')
    if (same.toUpperCase() !== same) return `[${same}${same.toUpperCase()}]`
    return '*?['.includes(letter) ? `[${letter}]` : letter
  })
  return `*${letters.join('')}*`
}
