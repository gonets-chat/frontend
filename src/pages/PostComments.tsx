import { useEffect, useRef, useState } from 'react'
import { Glass } from 'glisse'
import type { FormEvent } from 'react'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { FeedIcon } from '../components/ui/feed-icon'
import { getComments, publishComment, removeComment } from './home-feed'
import type { FeedComment, ServerComment } from './home-feed'
import { personName } from './messenger-api'

export function PostComments({ postId, viewerId, legacy, onLegacyPublished, onCount }: {
  postId: string
  viewerId: string
  legacy: FeedComment[]
  onLegacyPublished: (id: string) => void
  onCount: (count: number) => void
}) {
  const [items, setItems] = useState<ServerComment[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const draftId = useRef<string>(undefined)

  useEffect(() => {
    const controller = new AbortController()
    void getComments(postId, controller.signal).then((page) => {
      if (controller.signal.aborted) return
      setItems(page.items)
      setNext(page.next_before)
      onCount(page.comments_count)
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [postId, onCount, attempt])

  async function loadOlder() {
    if (loading || busy || !next) return
    setLoading(true)
    setError('')
    try {
      const page = await getComments(postId, undefined, next)
      setItems((current) => {
        const loaded = new Map(current.map((item) => [item.id, item]))
        for (const item of page.items) loaded.set(item.id, item)
        return [...loaded.values()]
      })
      setNext(page.next_before)
      onCount(page.comments_count)
    } catch {
      setError('Не удалось загрузить предыдущие комментарии.')
    } finally {
      setLoading(false)
    }
  }

  async function send(content: string, clientId: string, onSuccess: () => void) {
    setBusy(true)
    setError('')
    try {
      const result = await publishComment(postId, content, clientId)
      setItems((current) => [result.item, ...current.filter(({ id }) => id !== result.item.id)])
      onCount(result.comments_count)
      onSuccess()
    } catch {
      setError('Не удалось отправить комментарий. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || busy || loading) return
    const id = draftId.current ??= crypto.randomUUID()
    void send(text, id, () => {
      if (draftId.current === id) {
        draftId.current = undefined
        setDraft('')
      }
    })
  }

  async function remove(id: string) {
    setBusy(true)
    setError('')
    try {
      const result = await removeComment(postId, id)
      setItems((current) => current.filter((item) => item.id !== id))
      onCount(result.comments_count)
    } catch {
      setError('Не удалось удалить комментарий. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="home__comments" aria-busy={loading || busy}>
      {loading && <p className="m-0" role="status">Загружаем комментарии…</p>}
      {loadFailed && <p className="m-0" role="status">
        Не удалось загрузить комментарии. <button className="home__link" type="button" onClick={() => {
          setLoading(true)
          setLoadFailed(false)
          setAttempt((current) => current + 1)
        }}>Повторить</button>
      </p>}
      {items.length > 0 && <ul className="m-0 list-none p-0" role="list">
        {items.map((item) => <li key={item.id} className="home__comment wrap-anywhere">
          <ChatAvatar name={personName(item.author)} src={item.author.avatar_url} />
          <div className="min-w-0">
            <strong>{personName(item.author)}</strong>
            <p className="m-0 whitespace-pre-wrap">{item.content}</p>
            {item.author.id === viewerId && <button className="home__link" type="button" disabled={busy || loading} onClick={() => void remove(item.id)}>Удалить комментарий</button>}
          </div>
        </li>)}
      </ul>}
      {next && <button className="home__link justify-self-start" type="button" disabled={busy || loading} onClick={() => void loadOlder()}>Предыдущие комментарии</button>}
      {legacy.length > 0 && <section aria-label="Комментарии в этом браузере">
        <p className="m-0">Старые комментарии · видны только в этом браузере</p>
        <ul className="m-0 list-none p-0" role="list">
          {legacy.map((item) => <li key={item.id} className="home__comment wrap-anywhere">
            <ChatAvatar name={item.author} />
            <div className="min-w-0">
              <strong>{item.author}</strong>
              <p className="m-0 whitespace-pre-wrap">{item.text}</p>
              <button className="home__link" type="button" disabled={busy || loading} onClick={() => void send(item.text, item.id, () => onLegacyPublished(item.id))}>Опубликовать комментарий</button>
            </div>
          </li>)}
        </ul>
      </section>}
      {error && <p className="m-0" role="alert">{error}</p>}
      <Glass variant="regular" className="home__reply">
        <form className="home__reply-form" onSubmit={reply}>
          <input aria-label="Комментарий" placeholder="Комментарий" value={draft} maxLength={500} onChange={(event) => {
            draftId.current = undefined
            setDraft(event.currentTarget.value)
          }} />
          <button className="home__publish" type="submit" aria-label="Отправить комментарий" disabled={busy || loading || !draft.trim()}><FeedIcon kind="send" /></button>
        </form>
      </Glass>
    </div>
  )
}
