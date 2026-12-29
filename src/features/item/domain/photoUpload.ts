import { isAppError } from '../../../shared/api/errors.ts'
import type { ReadyPhoto } from '../../../shared/photo/photoPlace.ts'

/** What went wrong with a photo; each one has its words in `items:photo.problems`. */
export type PhotoProblem = 'cameraDenied' | 'cameraUnavailable' | 'notPicture' | 'tooBig' | 'noSpace' | 'offline' | 'subscription' | 'unavailable' | 'notSaved'

export class PhotoError extends Error {
  problem: PhotoProblem
  constructor(problem: PhotoProblem) {
    super(problem)
    this.name = 'PhotoError'
    this.problem = problem
  }
}

/** A picture file up to this size can be picked (docs/product-photos-contract.md). */
export const PHOTO_MAX_FILE_BYTES = 20 * 1024 * 1024
/** Longest side sent to the server, which makes the final sizes. */
export const PHOTO_UPLOAD_SIZE = 1600

const REFUSALS: Readonly<Record<string, PhotoProblem>> = {
  PHOTO_INVALID: 'notPicture',
  PHOTO_TOO_LARGE: 'tooBig',
  PHOTO_DISK_FULL: 'noSpace',
  SUBSCRIPTION_REQUIRED: 'subscription'
}

export function uploadProblem(error: unknown): PhotoProblem {
  if (error instanceof PhotoError) return error.problem
  if (!isAppError(error)) return 'unavailable'
  if (error.isConnectivity) return 'offline'
  return REFUSALS[error.serverMessage ?? ''] ?? 'unavailable'
}

const saveProblem = (error: unknown): PhotoProblem => (isAppError(error) && error.isConnectivity ? 'offline' : 'notSaved')

export type PhotoState = {
  /** The photo the product has now. */
  photoId: string | null
  /** The picture on the phone, shown while it is sent and after (nothing to download again). */
  preview: string | null
  /** `failed`: a change is waiting to be tried again or given up. */
  phase: 'idle' | 'converting' | 'uploading' | 'failed'
  problem: PhotoProblem | null
}

export const initialPhoto = (photoId: string | null): PhotoState => ({ photoId, preview: null, phase: 'idle', problem: null })

/** Writes the new value on the product (null = no photo). A form that saves with a button has nothing to do yet. */
export type CommitPhoto = (photoId: string | null) => Promise<void>

type Deps = {
  photoId: string | null
  /** Resolves with the id to write on the product. */
  upload: (photo: ReadyPhoto) => Promise<string>
  onState: (state: PhotoState) => void
}

/**
 * One product's photo in a form: get a picture ready, upload it, then write its id on the product. One change at a
 * time; a failed one keeps the picture, and the product keeps the photo it had until the new one is in place.
 */
export function createPhotoUpload({ photoId, upload, onState }: Deps) {
  let state = initialPhoto(photoId)
  let work: Promise<void> = Promise.resolve()
  let failed: ((commit: CommitPhoto) => Promise<void>) | null = null
  let shown: string | null = null

  const set = (patch: Partial<PhotoState>) => {
    state = { ...state, ...patch }
    onState(state)
  }
  const busy = () => state.phase === 'converting' || state.phase === 'uploading'
  const fail = (problem: PhotoProblem, again: (commit: CommitPhoto) => Promise<void>) => {
    failed = again
    set({ phase: 'failed', problem })
  }
  const done = (id: string | null, preview: string | null) => {
    failed = null
    shown = preview
    set({ photoId: id, preview, phase: 'idle', problem: null })
  }

  async function send(photo: ReadyPhoto, commit: CommitPhoto) {
    const again = (next: CommitPhoto) => send(photo, next)
    set({ preview: photo.uri, phase: 'uploading', problem: null })
    let id: string
    try {
      id = await upload(photo)
    } catch (err) {
      return fail(uploadProblem(err), again)
    }
    try {
      await commit(id)
    } catch (err) {
      return fail(saveProblem(err), again)
    }
    done(id, photo.uri)
  }

  async function take(prepare: () => Promise<ReadyPhoto>, commit: CommitPhoto) {
    set({ phase: 'converting', problem: null })
    let photo: ReadyPhoto
    try {
      photo = await prepare()
    } catch (err) {
      // Nothing was sent and nothing is waiting: the photo there was stays.
      failed = null
      return set({ preview: shown, phase: 'idle', problem: err instanceof PhotoError ? err.problem : 'notPicture' })
    }
    await send(photo, commit)
  }

  async function clear(commit: CommitPhoto) {
    set({ phase: 'uploading', problem: null })
    try {
      await commit(null)
    } catch (err) {
      return fail(saveProblem(err), clear)
    }
    done(null, null)
  }

  const start = (run: () => Promise<void>): Promise<void> => {
    if (!busy()) work = run()
    return work
  }

  return {
    /** A picture was chosen: `prepare` makes it small. */
    use: (prepare: () => Promise<ReadyPhoto>, commit: CommitPhoto) => start(() => take(prepare, commit)),
    remove: (commit: CommitPhoto) => start(() => clear(commit)),
    retry: (commit: CommitPhoto) => start(() => failed?.(commit) ?? Promise.resolve()),
    /** Gives up the change that failed: the product keeps the photo it had, or none. */
    giveUp() {
      if (busy()) return
      failed = null
      set({ preview: shown, phase: 'idle', problem: null })
    },
    /** Choosing did not get as far as a picture (no camera permission...). */
    problem(problem: PhotoProblem | null) {
      if (state.phase === 'idle') set({ problem })
    },
    /** Saving waits here for a photo on its way. `settled` is false while a failed one needs a decision. */
    async settle(): Promise<{ settled: boolean; photoId: string | null }> {
      await work
      return { settled: state.phase !== 'failed', photoId: state.photoId }
    }
  }
}

type WithModifiers = { deletedAt: string | null; modifiers: readonly { isActive: boolean; modifierId: string | null; modifier?: { id: string } | null }[] }

/** How many products use this shared extra (its photo changes in all of them). */
export const productsUsing = (items: readonly WithModifiers[], modifierId: string | null): number =>
  modifierId === null ? 0 : items.filter((item) => !item.deletedAt && item.modifiers.some((m) => m.isActive && (m.modifierId ?? m.modifier?.id) === modifierId)).length
