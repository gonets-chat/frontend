import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { withCipher } from '../app/e2e'
import type { SecretContent } from '../app/e2e'
import { forwardMessage, getChatSummaries, messageLimit } from './messenger-api'
import type { ChatMessage, ChatSummary } from './messenger-api'
import type { MessengerSocket } from './messenger-socket'

const notEveryone = 'Не у всех участников чата включено шифрование: зашифрованное сообщение туда не отправить.'

/** What an encrypted message holds, with new text; the file (if any) keeps its key. */
function secretOf(message: ChatMessage, text: string, withReply: boolean): SecretContent {
  const file = message.fileKey && message.attachment ? { f: { n: message.attachment.name, ...message.fileKey } } : {}
  const reply = withReply && message.reply ? { r: message.reply.text } : {}
  return { t: text, ...reply, ...file }
}

export function MessageActions({ message, own, socket, onClose, onReply }: {
  message: ChatMessage
  /** Only your own messages can be edited or deleted. */
  own: boolean
  socket: MessengerSocket
  onClose: () => void
  onReply: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const pointerPressed = useRef(false)
  const backdropPressed = useRef(false)
  const [mode, setMode] = useState<'menu' | 'edit' | 'delete' | 'forward'>('menu')
  const [chats, setChats] = useState<ChatSummary[]>()
  const [draft, setDraft] = useState(message.text)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const text = draft.trim()
  const title = mode === 'edit' ? 'Изменить сообщение' : mode === 'delete' ? 'Удалить сообщение?' : mode === 'forward' ? 'Переслать в…' : 'Действия с сообщением'

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  useEffect(() => {
    if (mode === 'edit') input.current?.focus()
    if (mode === 'delete') dialog.current?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus()
  }, [mode])

  useEffect(() => {
    if (mode !== 'forward') return
    const controller = new AbortController()
    getChatSummaries([], controller.signal).then(setChats).catch(() => {
      if (!controller.signal.aborted) setError('Не удалось загрузить чаты.')
    })
    return () => controller.abort()
  }, [mode])

  async function forwardTo(chat: ChatSummary) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (message.e2e) {
        if (message.secure !== 'open') throw new Error('Сообщение ещё не расшифровано.')
        await withCipher(chat.id, secretOf(message, message.text, false), (e2e) => {
          if (!e2e) throw new Error(notEveryone)
          return forwardMessage(chat.id, message.id, e2e)
        })
      } else if (!message.attachment) {
        // Plain text goes into an encrypted chat encrypted.
        await withCipher(chat.id, { t: message.text }, (e2e) => forwardMessage(chat.id, message.id, e2e))
      } else {
        await forwardMessage(chat.id, message.id)
      }
      onClose()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось переслать сообщение.')
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || mode === 'menu' || mode === 'edit' && (!text || text === message.text)) return
    setBusy(true)
    setError('')
    try {
      if (mode === 'edit' && message.e2e) {
        await withCipher(message.chat_id, secretOf(message, text, true), (e2e) => {
          if (!e2e) throw new Error(notEveryone)
          return socket.editMessage(message.id, '', e2e)
        })
      } else if (mode === 'edit') await socket.editMessage(message.id, text)
      else await socket.deleteMessage(message.id)
      onClose()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось выполнить действие.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="message-actions"
      aria-labelledby="message-actions-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
      onPointerDown={(event) => {
        pointerPressed.current = true
        backdropPressed.current = event.target === event.currentTarget
      }}
      onClickCapture={(event) => {
        // The touch that opened the dialog can generate a click on a newly visible button.
        if (event.detail > 0 && !pointerPressed.current) {
          event.preventDefault()
          event.stopPropagation()
        }
        pointerPressed.current = false
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && backdropPressed.current && !busy) onClose()
        backdropPressed.current = false
      }}
    >
      <form className="message-actions__form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
        <h2 id="message-actions-title" className="m-0">{title}</h2>
        {mode === 'menu' ? (
          <div className="message-actions__buttons" data-layout="vertical">
            <button type="button" onClick={() => { onReply(); onClose() }}>Ответить</button>
            <button type="button" onClick={() => setMode('forward')}>Переслать</button>
            {own && !message.attachment && <button type="button" onClick={() => setMode('edit')}>Изменить</button>}
            {own && <button type="button" data-tone="danger" onClick={() => setMode('delete')}>Удалить</button>}
            <button type="button" onClick={onClose}>Закрыть</button>
          </div>
        ) : mode === 'forward' ? (
          <>
            {error && <p className="m-0" role="alert">{error}</p>}
            {!chats && !error && <p className="m-0" role="status">Загружаем чаты…</p>}
            {chats && !chats.length && <p className="m-0">У вас пока нет других чатов.</p>}
            {chats && (
              <ul className="message-actions__chats m-0 list-none p-0" role="list">
                {chats.map((chat) => (
                  <li key={chat.id}>
                    <button type="button" disabled={busy} onClick={() => void forwardTo(chat)}>{chat.title}</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="message-actions__buttons">
              <button type="button" disabled={busy} onClick={() => setMode('menu')}>Назад</button>
            </div>
          </>
        ) : (
          <>
            {mode === 'edit' ? (
              <textarea ref={input} aria-label="Текст сообщения" rows={4} maxLength={messageLimit} value={draft} readOnly={busy} onChange={(event) => setDraft(event.currentTarget.value)} />
            ) : <p className="m-0">Сообщение исчезнет из чата у всех участников.</p>}
            {error && <p className="m-0" role="alert">{error}</p>}
            <div className="message-actions__buttons">
              <button type="button" data-cancel disabled={busy} onClick={onClose}>Отмена</button>
              <button type="submit" data-tone={mode === 'delete' ? 'danger' : 'primary'} disabled={busy || mode === 'edit' && (!text || text === message.text)}>
                {mode === 'edit' ? 'Сохранить' : 'Удалить у всех'}
              </button>
            </div>
          </>
        )}
      </form>
    </dialog>
  )
}
