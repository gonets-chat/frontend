import { useState } from 'react'
import type { FormEvent } from 'react'
import { Glass } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { FeedIcon } from '../components/ui/feed-icon'
import { ProfileHeader } from '../components/ui/profile-header'
import { CommunityAvatar } from './CommunityAvatar'
import { communityIcon } from './community-list'
import { getCommunityPage, publishCommunityPost, setCommunitySubscription } from './community-data'
import type { CommunityProfile } from './community-data'
import { PostCard } from './FeedPostCard'
import { feedPost, setPostBookmark, setPostLike } from './home-feed'
import type { ServerFeed, ServerPost } from './home-feed'
import { personName } from './messenger-api'

export function LiveCommunity({ initial, feed }: { initial: CommunityProfile; feed: ServerFeed }) {
  const [community, setCommunity] = useState(initial)
  const [posts, setPosts] = useState(feed.items)
  const [cursor, setCursor] = useState(feed.next_before)
  const [draft, setDraft] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [subscribing, setSubscribing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const author = personName(feed.viewer)

  function updatePost(id: string, change: Partial<ServerPost>) {
    setPosts((current) => current.map((post) => post.id === id ? { ...post, ...change } : post))
  }

  async function changeLike(id: string, liked: boolean) {
    setNotice('')
    try {
      updatePost(id, await setPostLike(id, liked))
    } catch {
      setNotice('Не удалось изменить лайк. Попробуйте ещё раз.')
    }
  }

  async function toggleSubscription() {
    setSubscribing(true)
    setNotice('')
    try {
      setCommunity(await setCommunitySubscription(community.slug, !community.subscribed))
    } catch {
      setNotice('Не удалось изменить подписку. Попробуйте ещё раз.')
    } finally {
      setSubscribing(false)
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || publishing) return
    setPublishing(true)
    setNotice('')
    try {
      const post = await publishCommunityPost(community.slug, text)
      setPosts((current) => [post, ...current])
      setDraft((current) => current === draft ? '' : current)
    } catch {
      setNotice('Не удалось опубликовать запись. Текст остался в поле ввода.')
    } finally {
      setPublishing(false)
    }
  }

  async function loadOlder() {
    if (!cursor || loading) return
    setLoading(true)
    setNotice('')
    try {
      const { feed: page } = await getCommunityPage(community.slug, undefined, cursor)
      setPosts((current) => {
        const existing = new Set(current.map(({ id }) => id))
        return [...current, ...page.items.filter(({ id }) => !existing.has(id))]
      })
      setCursor(page.next_before)
    } catch {
      setNotice('Не удалось загрузить более ранние записи.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="profile community" aria-labelledby="profile-name">
      <ProfileHeader
        glass
        name={community.name}
        detail={community.category ?? undefined}
        avatar={community.avatar_url
          ? <ChatAvatar className="profile__avatar" name={community.name} src={community.avatar_url} />
          : <CommunityAvatar id={community.slug} icon={communityIcon(community.slug)} className="profile__avatar" />}
        actions={!community.can_publish && <button className="profile__button community__subscribe" type="button" disabled={subscribing} aria-pressed={community.subscribed} onClick={() => void toggleSubscription()}>
          {community.subscribed ? 'Отписаться' : 'Подписаться'}
        </button>}
      />
      {notice && <p className="profile__notice m-0" role="status">{notice}</p>}
      <div className="community__layout">
        <Glass variant="regular" role="region" className="community__panel" aria-labelledby="community-live-posts">
          <header className="community__toolbar"><h2 id="community-live-posts" className="m-0">Публикации</h2></header>
          {community.can_publish && <Glass variant="regular" className="home__composer">
            <form className="home__composer-form" onSubmit={publish}>
              <CommunityAvatar id={community.slug} icon={communityIcon(community.slug)} />
              <textarea aria-label="Запись сообщества" placeholder="Написать от имени сообщества" maxLength={4000} rows={1} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} />
              <button className="home__publish" type="submit" aria-label="Опубликовать запись" disabled={publishing || !draft.trim()}><FeedIcon kind="send" /></button>
            </form>
          </Glass>}
          <div className="home__posts">
            {posts.map((post) => <PostCard
              key={post.id} post={feedPost(post)} author={author} viewerId={feed.viewer.id} saved={post.saved}
              onServerBookmark={async (id, saved) => updatePost(id, await setPostBookmark(id, saved))}
              onServerLike={changeLike}
            />)}
            {!posts.length && <p className="community__empty m-0">Публикаций пока нет.</p>}
            {cursor && <button className="home__link" type="button" disabled={loading} onClick={() => void loadOlder()}>Более ранние записи</button>}
          </div>
        </Glass>
        <aside className="community__sidebar" aria-label="О сообществе">
          <Glass variant="regular" className="community__panel flex flex-col gap-2">
            <h2 className="m-0">О сообществе</h2>
            {community.description && <p className="m-0">{community.description}</p>}
            <p className="m-0" role="status">Подписчики: {community.members_count}</p>
          </Glass>
        </aside>
      </div>
    </section>
  )
}
