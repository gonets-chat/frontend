import { useEffect, useState } from 'react'
import { Link, useLoaderData, useRevalidator } from 'react-router'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { PostComposer } from '../components/ui/post-composer'
import { CommunityAvatar } from './CommunityAvatar'
import { communityIcon } from './community-list'
import type { CommunityListItem } from './community-list'
import { PostCard } from './FeedPostCard'
import { deletePost, demoPosts, feedPost, getFeedPage, publishPost, readFeed, setPostBookmark, setPostLike, updateFeedStorage } from './home-feed'
import type { FeedPost, loadHome, PostActivity, ServerReaction } from './home-feed'
import { personName } from './messenger-api'
import type { Person } from './messenger-api'
import { useChatPresence } from './use-chat-presence'
import './home-page.css'

export function HomePage() {
  const { friends, feed, communities, migrationFailed } = useLoaderData<typeof loadHome>()
  const presence = useChatPresence('friends')
  const online = friends.filter((person) => presence.get(person.id) ?? person.is_online)
  return <Feed key={feed.viewer.id} feed={feed} communities={communities} migrationFailed={migrationFailed} online={online} />
}

function Feed({ feed, communities, migrationFailed, online }: {
  feed: Awaited<ReturnType<typeof loadHome>>['feed']; communities: CommunityListItem[]; migrationFailed: boolean; online: Person[]
}) {
  const author = personName(feed.viewer)
  const avatar = feed.viewer.avatar_url
  const storageKey = 'gonets-feed-v1:' + feed.viewer.id
  const [state, setState] = useState(() => readFeed(storageKey))
  const [published, setPublished] = useState<FeedPost[]>([])
  const [older, setOlder] = useState<{ posts: FeedPost[]; next: string | null }>()
  const [reactions, setReactions] = useState<Record<string, ServerReaction>>({})
  const [loadingOlder, setLoadingOlder] = useState(false)
  // The saved-posts view has no button on the feed for now; its loading code stays for when it returns.
  const [savedView] = useState(false)
  const [savedPage, setSavedPage] = useState<{ posts: FeedPost[]; next: string | null }>()
  const [savedError, setSavedError] = useState(false)
  const [savedAttempt, setSavedAttempt] = useState(0)
  const [bookmarks, setBookmarks] = useState<Record<string, boolean>>({})
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set())
  const retry = useRevalidator()
  const [notice, setNotice] = useState('')
  const nextPage = savedView ? savedPage?.next : older ? older.next : feed.next_before
  const serverPosts = new Map<string, FeedPost>()
  for (const post of [...published, ...feed.items.map(feedPost), ...(older?.posts ?? [])]) {
    if (!serverPosts.has(post.id) && !deleted.has(post.id)) serverPosts.set(post.id, post)
  }
  const localPosts = [...state.posts, ...demoPosts]
  const posts = savedView
    ? [...(savedPage?.posts ?? []), ...localPosts.filter(({ id }) => state.activity[id]?.saved)]
    : [...serverPosts.values(), ...localPosts]

  useEffect(() => {
    if (!savedView) return
    const controller = new AbortController()
    void getFeedPage(controller.signal, undefined, true).then((page) => {
      if (!controller.signal.aborted) setSavedPage({ posts: page.items.map(feedPost), next: page.next_before })
    }).catch(() => {
      if (!controller.signal.aborted) setSavedError(true)
    })
    return () => controller.abort()
  }, [savedView, savedAttempt])

  async function publish(content: string, photos: Blob[]) {
    setNotice('')
    const post = await publishPost(content, photos)
    setPublished((current) => [feedPost(post), ...current])
  }

  async function loadOlder() {
    if (!nextPage || loadingOlder) return
    setLoadingOlder(true)
    setNotice('')
    try {
      const page = await getFeedPage(undefined, nextPage, savedView)
      const append = (current: typeof older) => {
        const items = new Map((current?.posts ?? []).map((post) => [post.id, post]))
        for (const post of page.items) items.set(post.id, feedPost(post))
        return { posts: [...items.values()], next: page.next_before }
      }
      if (savedView) setSavedPage((current) => current ? append(current) : current)
      else setOlder(append)
    } catch {
      setNotice('Не удалось загрузить более ранние посты.')
    } finally {
      setLoadingOlder(false)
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

  async function removePost(id: string) {
    await deletePost(id)
    setDeleted((current) => new Set(current).add(id))
  }

  async function changeBookmark(id: string, saved: boolean) {
    const result = await setPostBookmark(id, saved)
    setBookmarks((current) => ({ ...current, [id]: result.saved }))
    if (!result.saved) {
      setSavedPage((current) => current && { ...current, posts: current.posts.filter((post) => post.id !== id) })
    }
  }

  function updatePost(id: string, update: (activity: PostActivity) => PostActivity) {
    const { state: next, persisted } = updateFeedStorage(storageKey, state, (current) => ({
      ...current, activity: { ...current.activity, [id]: update(current.activity[id] ?? {}) },
    }))
    setState(next)
    setNotice(persisted ? '' : 'Изменения видны до обновления страницы. Сохранить их в браузере не удалось.')
  }

  return (
    <div className="home">
      <div className="home__layout">
        <section className="home__feed" aria-labelledby="home-title">
          <h1 id="home-title" className="sr-only">Лента</h1>
          {!savedView && (
            <PostComposer avatar={<ChatAvatar name={author} src={avatar} />} onPublish={publish} />
          )}
          {notice && <p className="home__notice" role="status">{notice}</p>}
          {migrationFailed && <p className="home__notice" role="status">
            Не все закладки удалось перенести. <button className="home__link" type="button" disabled={retry.state !== 'idle'} onClick={() => {
              void retry.revalidate().then(() => {
                if (savedView) {
                  setSavedError(false)
                  setSavedAttempt((current) => current + 1)
                }
              })
            }}>Повторить</button>
          </p>}
          <div className="home__posts">
            {savedView && (savedError ? (
              <p className="home__notice" role="status">Не удалось загрузить сохранённые посты. <button className="home__link" type="button" onClick={() => {
                setSavedError(false)
                setSavedAttempt((current) => current + 1)
              }}>Повторить</button></p>
            ) : !savedPage && <p className="home__notice" role="status">Загружаем сохранённые посты…</p>)}
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                author={author}
                viewerId={feed.viewer.id}
                activity={state.activity[post.id] ?? {}}
                reaction={reactions[post.id]}
                saved={savedView ? post.saved : bookmarks[post.id] ?? post.saved}
                onChange={(update) => updatePost(post.id, update)}
                onServerLike={changeLike}
                onServerBookmark={changeBookmark}
                onDelete={removePost}
              />
            ))}
            {!posts.length && (!savedView || savedPage && !savedError) && <p className="home__notice">{savedView ? 'Сохранённых постов пока нет.' : 'Здесь пока нет публикаций.'}</p>}
            {nextPage && <button className="home__link" type="button" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? 'Загрузка…' : 'Более ранние посты'}</button>}
          </div>
        </section>

        <aside className="home__sidebar" aria-label="Сообщества и друзья">
          <section aria-labelledby="home-communities">
            <div className="home__side-card">
              <h2 className="m-0" id="home-communities">Сообщества</h2>
              <ul className="home__communities m-0 list-none p-0" role="list">
                {communities.slice(0, 6).map(({ slug, name, avatar_url }) => (
                  <li key={slug}>
                    <Link to={`/communities/${slug}`}>
                      <CommunityAvatar id={slug} icon={communityIcon(slug)} src={avatar_url} />
                      <span>{name}</span>
                      <span className="home__chevron" aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link className="home__all" to="/communities">Все сообщества</Link>
            </div>
          </section>

          <section aria-labelledby="home-online">
            <div className="home__side-card">
              <h2 className="m-0" id="home-online"><Link to="/friends?view=online">Друзья онлайн</Link></h2>
              {online.length ? (
                <ul className="home__online m-0 list-none p-0" role="list">
                  {online.slice(0, 3).map((person) => (
                    <li key={person.id}>
                      <Link to={'/friends/' + encodeURIComponent(person.id)} title={personName(person)}>
                        <span className="home__online-avatar"><ChatAvatar name={personName(person)} src={person.avatar_url} /></span>
                        <span className="block truncate">{person.first_name || person.username}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="home__notice m-0">Сейчас никого нет в сети.</p>}
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}

export function HomeErrorPage() {
  const retry = useRevalidator()
  return (
    <section className="home home__panel home__feed" aria-labelledby="home-title">
      <h1 id="home-title" className="m-0">Лента недоступна</h1>
      <button className="home__link" type="button" disabled={retry.state !== 'idle'} onClick={() => void retry.revalidate()}>Повторить</button>
    </section>
  )
}
