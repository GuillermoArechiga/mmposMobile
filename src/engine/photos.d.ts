/** Types for photos.js. */
/** Photos that would be lost if this device were wiped now. */
export function countWaitingPhotos(): number
/** Deletes every photo file and leaves out what was still arriving. */
export function forgetPhotos(): Promise<void>
/** Told when a photo that was missing can now be shown. Returns how to stop. */
export function onPhotoAvailable(listener: (photoId: string) => void): () => void
/** Does the server take photos? The last answer known, also offline. */
export function photosEnabled(): Promise<boolean>
/** Null when this device does not have it; a `full` one is then downloaded. */
export function readPhoto(photoId: string, size: 'thumb' | 'full'): Promise<{ bytes: Uint8Array; type: string; final: boolean } | null>
/** Keeps a picture here, also offline, and queues its upload. */
export function savePhoto(input: { bytes: Uint8Array }): Promise<{ success: true; photoId: string } | { success: false; message: string }>
export function sendPhotos(): Promise<void>
/** Uploading, downloading and cleaning in the background, until stopPhotos or closeEngine. */
export function startPhotos(): void
export function stopPhotos(): void
/** One round of that now. */
export function wakePhotos(): Promise<unknown>
