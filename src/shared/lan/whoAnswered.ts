/**
 * A main refused this phone's link. Was it unlinked? The router may have given our main's address to another one, which
 * does not know this phone either: only our own main can unlink it. Pure and injectable, so it is tested here.
 */
export type RefusalDeps = {
  /** The main this phone is linked to (null: linked before that was remembered). */
  mainId: string | null
  /** Who is at the saved address now; null when nothing answers. */
  whoIsThere: () => Promise<string | null>
  /** Whoever is there proves it still holds this link: the refusal came from somewhere else, just before moving. */
  holdsLink: () => Promise<boolean>
  /** Looks for ours at another address and moves there; true when it was found. */
  relocate: () => Promise<boolean>
}

/** True only when our own main refused it. Otherwise the link is kept, and ours is being looked for. */
export async function wasUnlinked({ mainId, whoIsThere, holdsLink, relocate }: RefusalDeps): Promise<boolean> {
  const answering = await whoIsThere()
  if (answering === null || (await holdsLink())) return false
  if (mainId === null) return !(await relocate())
  if (answering === mainId) return true
  void relocate()
  return false
}
