import { useEffect, useRef } from 'react'
import { Download, X } from 'lucide-react'
import './photo-viewer.css'

/** `opener` is what to focus again once the photo closes, so focus doesn't fall to the page. */
export type Photo = { src: string; alt: string; opener?: HTMLElement | null }

/** A photo over the whole window, as Telegram opens one: Escape, the cross or a click beside it closes it. */
export function PhotoViewer({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    const opener = photo.opener
    element?.showModal()
    return () => {
      element?.close()
      // `focusVisible: false` keeps the ring off when the browser supports it; a Tab key still shows it.
      opener?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
    }
  }, [photo.opener])

  return (
    <dialog
      ref={dialog}
      className="photo-viewer"
      aria-label={photo.alt || 'Фотография'}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => {
        // Anything but the photo and the toolbar closes it.
        if (!(event.target instanceof Element) || !event.target.closest('.photo-viewer__image, .photo-viewer__toolbar')) onClose()
      }}
    >
      <div className="photo-viewer__toolbar">
        <a className="photo-viewer__action" href={photo.src} download aria-label="Скачать" title="Скачать">
          <Download size={22} aria-hidden="true" />
        </a>
        <button className="photo-viewer__action" type="button" aria-label="Закрыть" title="Закрыть" onClick={onClose} autoFocus>
          <X size={24} aria-hidden="true" />
        </button>
      </div>
      <img className="photo-viewer__image" src={photo.src} alt={photo.alt} />
    </dialog>
  )
}
