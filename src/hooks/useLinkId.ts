import { useBackend } from '../backend'
import type { Card } from '../backend/types'

/** The photo to link to, or null when it is not public. In the demo, own photos exist only in this browser. */
export function useLinkId(photo: Pick<Card, 'photoId' | 'mine' | 'status'>) {
  const { demo } = useBackend()
  return photo.status === 'live' && !(demo && photo.mine) ? photo.photoId : null
}
