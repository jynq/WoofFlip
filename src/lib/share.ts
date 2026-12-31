/** Where people who see a shared meme can find the app. Also written on every saved picture. */
export const SITE = 'woofflip.jyn.com.pl'

/** Links to the photo when others can open it, and to the start page when it exists only in this browser. */
export const shareLink = (photoId: string | null) => `https://${SITE}/${photoId ? `#/photo/${photoId}` : ''}`

const toFile = (picture: Blob, name: string) => {
  const slug = name
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .toLowerCase()
  return new File([picture], `woofflip-${slug}.jpg`, { type: 'image/jpeg' })
}

/** False when this device has no share sheet that takes pictures. */
export const canSharePictures = () =>
  Boolean(navigator.canShare?.({ files: [new File([''], 'meme.jpg', { type: 'image/jpeg' })] }))

/**
 * Opens the share sheet with the picture and the link. The link goes into the text,
 * because several apps drop the picture when a separate address comes with it.
 */
export async function shareMeme(picture: Blob, name: string, text: string): Promise<'shared' | 'failed'> {
  try {
    await navigator.share({ files: [toFile(picture, name)], text })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) return 'failed'
  }
  return 'shared'
}

export function downloadMeme(picture: Blob, name: string) {
  const file = toFile(picture, name)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
