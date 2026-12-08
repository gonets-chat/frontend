// Photos go to the server smaller: at most 2048 px on the long side, as JPEG. A phone's photo of
// 4–8 MB becomes 300–800 KB, so ten of them fit the server's 10 MB for one post.

const longSide = 2048
const keepUnder = 1.5 * 1024 * 1024

export const photoTypes = ['image/jpeg', 'image/png', 'image/webp']
export const maxPhotos = 10

export async function preparePhoto(file: File): Promise<Blob> {
  if (!photoTypes.includes(file.type)) throw new Error('Выберите JPEG, PNG или WebP.')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Не удалось открыть картинку.')
  })
  try {
    const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height))
    // Small enough already: sent as it is, so a PNG with transparency stays one.
    if (scale === 1 && file.size <= keepUnder) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')
    if (!context) return file
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob ?? file
  } finally {
    bitmap.close()
  }
}
