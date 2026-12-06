import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Glass } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { FeedIcon } from '../components/ui/feed-icon'
import { PostCard } from './FeedPostCard'
import { feedPost, getUserPosts, publishPost, setPostBookmark, setPostLike } from './home-feed'
import type { FeedPost, ServerReaction } from './home-feed'
import { personName } from './messenger-api'
import type { Person } from './messenger-api'
import './home-page.css'

const postLimit = 4_000

/** The posts on someone's page, newest first; on your own page, a field to write one above them. */
export function ProfileWall({ person, own }: { person: Person; own: boolean }) {
  const author = personName(person)
  const [posts, setPosts] = useState<FeedPost[]>([])
  const [viewerId, setViewerId] = useState<string>()
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState('')
  const [posting, setPosting] = useState(false)
  const [notice, setNotice] = useState('')
  const [reactions, setReactions] = useState<Record<string, ServerReaction>>({})
  const [bookmarks, setBookmarks] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const controller = new AbortController()
    void getUserPosts(person.id, controller.signal).then((page) => {
      setPosts(page.items.map(feedPost))
      setViewerId(page.viewer.id)
      setNext(page.next_before)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [person.id, attempt])

  async function loadOlder() {
    if (!next || loading) return
    setLoading(true)
    setNotice('')
    try {
      const page = await getUserPosts(person.id, undefined, next)
      setPosts((current) => {
        const known = new Set(current.map(({ id }) => id))
        return [...current, ...page.items.map(feedPost).filter(({ id }) => !known.has(id))]
      })
      setNext(page.next_before)
    } catch {
      setNotice('Не удалось загрузить более ранние записи.')
    } finally {
      setLoading(false)
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (posting || !text || text.length > postLimit) return
    setPosting(true)
    setNotice('')
    try {
      const post = await publishPost(text)
      setPosts((current) => [feedPost(post), ...current])
      setDraft((current) => current === draft ? '' : current)
    } catch {
      setNotice('Не удалось опубликовать запись. Текст остался в поле ввода.')
    } finally {
      setPosting(false)
    }
  }

  async function changeLike(id: string, liked: boolean) {
    setNotice('')
    try {
      const reaction = await setPostLike(id, liked)
      setReactions((current) => ({ ...current, [id]: reaction }))
    } catch {
      setNotice('Не удалось изменить лайк. Попробуйте ещё раз.')
    }
  }

  async function changeBookmark(id: string, saved: boolean) {
    const result = await setPostBookmark(id, saved)
    setBookmarks((current) => ({ ...current, [id]: result.saved }))
  }

  return (
    <section className="profile-wall" aria-labelledby="profile-wall-title">
      <h2 className="profile-wall__title m-0" id="profile-wall-title">{own ? 'Мои записи' : 'Записи'}</h2>
      {own && (
        <Glass variant="regular" className="home__composer profile-wall__composer">
          <form className="home__composer-form" onSubmit={publish}>
            <ChatAvatar name={author} src={person.avatar_url} />
            <textarea aria-label="Написать пост" placeholder="Написать пост" maxLength={postLimit} rows={1} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} />
            <button className="home__publish" type="submit" disabled={posting || !draft.trim()} aria-label="Опубликовать" title="Опубликовать"><FeedIcon kind="send" /></button>
          </form>
        </Glass>
      )}
      {notice && <p className="home__notice" role="status">{notice}</p>}
      <div className="home__posts">
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            author={author}
            viewerId={viewerId}
            reaction={reactions[post.id]}
            saved={bookmarks[post.id] ?? post.saved}
            onServerLike={changeLike}
            onServerBookmark={changeBookmark}
          />
        ))}
        {failed && (
          <p className="home__notice" role="alert">
            Не удалось загрузить записи. <button className="home__link" type="button" onClick={() => {
              setLoading(true)
              setFailed(false)
              setAttempt((current) => current + 1)
            }}>Повторить</button>
          </p>
        )}
        {loading && !posts.length && <p className="home__notice" role="status">Загружаем записи…</p>}
        {!loading && !failed && !posts.length && (
          <p className="home__notice">{own ? 'Здесь появятся ваши записи. Напишите первую.' : 'Записей пока нет.'}</p>
        )}
        {next && <button className="home__link" type="button" disabled={loading} onClick={() => void loadOlder()}>{loading ? 'Загрузка…' : 'Более ранние записи'}</button>}
      </div>
    </section>
  )
}
