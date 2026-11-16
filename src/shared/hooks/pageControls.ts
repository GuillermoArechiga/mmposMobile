/**
 * What a list inside a tabbed page lends to the page: its pull-to-refresh and its "add" (the page's header button).
 * The list registers them in a ref while it is shown.
 */
export type PageControls = { refresh: () => Promise<unknown>; add: () => void }
