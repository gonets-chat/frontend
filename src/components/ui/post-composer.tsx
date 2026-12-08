import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { Glass } from 'glisse'
import { FeedIcon } from './feed-icon'
import { maxPhotos, photoTypes, preparePhoto } from './prepare-photo'

const postLimit = 4_000

type Picked = { id: string; blob: Blob; url: string }

/** The field to write a post: text, up to ten photos with a preview of each, and the send button.
    The feed, a person's page and a community's page all use it. */
export function PostComposer({ avatar, label = 'Написать пост', placeholder = 'Написать пост', className = '', onPublish }: {
  avatar: ReactNode
  label?: string
  placeholder?: string
  className?: string
  /** Sends the post; throws to keep the text and photos in the field. */
  onPublish: (content: string, photos: Blob[]) => Promise<void>
}) {
  const [draft, setDraft] = useState('')
  const [photos, setPhotos] = useState<Picked[]>([])
  const [preparing, setPreparing] = useState(false)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const urls = useRef(new Set<string>())

  // The previews' object URLs are let go when the field goes away.
  useEffect(() => () => {
    for (const url of urls.current) URL.revokeObjectURL(url)
  }, [])

  function forget(picked: Picked[]) {
    for (const { url } of picked) {
      URL.revokeObjectURL(url)
      urls.current.delete(url)
    }
  }

  async function pick(files: File[]) {
    const room = maxPhotos - photos.length
    if (room <= 0) {
      setError(`Можно приложить не больше ${maxPhotos} фото.`)
      return
    }
    setError(files.length > room ? `Можно приложить не больше ${maxPhotos} фото: лишние не добавлены.` : '')
    setPreparing(true)
    const added: Picked[] = []
    for (const file of files.slice(0, room)) {
      try {
        const blob = await preparePhoto(file)
        const url = URL.createObjectURL(blob)
        urls.current.add(url)
        added.push({ id: crypto.randomUUID(), blob, url })
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Не удалось открыть картинку.')
      }
    }
    setPhotos((current) => [...current, ...added])
    setPreparing(false)
  }

  function remove(id: string) {
    setPhotos((current) => {
      forget(current.filter((photo) => photo.id === id))
      return current.filter((photo) => photo.id !== id)
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (posting || preparing || (!text && !photos.length) || text.length > postLimit) return
    setPosting(true)
    setError('')
    try {
      await onPublish(text, photos.map(({ blob }) => blob))
      setDraft((current) => (current === draft ? '' : current))
      forget(photos)
      setPhotos([])
    } catch {
      setError('Не удалось опубликовать. Текст и фото остались в поле.')
    } finally {
      setPosting(false)
    }
  }

  const ready = (draft.trim().length > 0 || photos.length > 0) && !preparing

  return (
    <>
      <Glass variant="regular" className={`home__composer ${className}`}>
        <form className="home__composer-form" onSubmit={(event) => void submit(event)} aria-busy={posting || preparing}>
          {avatar}
          <textarea aria-label={label} placeholder={placeholder} maxLength={postLimit} rows={1} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} />
          <button
            className="home__attach"
            type="button"
            aria-label="Добавить фото"
            title="Добавить фото"
            disabled={posting || photos.length >= maxPhotos}
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlus size={20} aria-hidden="true" />
          </button>
          <button className="home__publish" type="submit" disabled={posting || !ready} aria-label="Опубликовать" title="Опубликовать"><FeedIcon kind="send" /></button>
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept={photoTypes.join(',')}
            multiple
            tabIndex={-1}
            onChange={(event) => {
              const files = [...(event.currentTarget.files ?? [])]
              event.currentTarget.value = ''
              if (files.length) void pick(files)
            }}
          />
        </form>
        {(photos.length > 0 || preparing) && (
          <ul className="home__composer-photos m-0 list-none p-0" aria-label="Выбранные фото">
            {photos.map((photo, index) => (
              <li key={photo.id} className="home__composer-photo">
                <img src={photo.url} alt={`Фото ${index + 1}`} />
                <button type="button" aria-label={`Убрать фото ${index + 1}`} title="Убрать" disabled={posting} onClick={() => remove(photo.id)}>
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            {preparing && <li className="home__composer-photo" data-loading><span className="sr-only">Готовим фото…</span></li>}
          </ul>
        )}
      </Glass>
      {error && <p className="home__notice" role="alert">{error}</p>}
    </>
  )
}
