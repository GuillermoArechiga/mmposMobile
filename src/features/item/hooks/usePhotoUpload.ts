import { useState } from 'react'
import { useFormPhotos } from '@/shared/photo/photos'
import { createPhotoUpload, initialPhoto, PhotoError, type CommitPhoto, type PhotoState } from '../domain/photoUpload'
import { photoPicker, type PhotoOrigin } from '../services/photoPicker'

const nothingYet: CommitPhoto = async () => undefined

/**
 * A form's photo (see createPhotoUpload). `commit` writes it on what is being edited as soon as it is uploaded; a form
 * that adds something leaves it out and reads `settle()` when saving. A change goes on if the form is closed.
 */
export function usePhotoUpload(photoId: string | null, commit: CommitPhoto = nothingYet) {
  const place = useFormPhotos()
  const [state, setState] = useState<PhotoState>(() => initialPhoto(photoId))
  const [upload] = useState(() => createPhotoUpload({ photoId, upload: (photo) => place.save(photo), onState: setState }))

  const choose = async (origin: PhotoOrigin) => {
    try {
      const picked = await photoPicker.choose(origin)
      if (picked) await upload.use(() => photoPicker.prepare(picked), commit)
    } catch (err) {
      upload.problem(err instanceof PhotoError ? err.problem : 'notPicture')
    }
  }

  return { state, choose, retry: () => upload.retry(commit), remove: () => upload.remove(commit), giveUp: upload.giveUp, settle: upload.settle }
}

export type PhotoUpload = ReturnType<typeof usePhotoUpload>
