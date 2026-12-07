import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Glass } from 'glisse'
import { Link } from 'react-router'
import { Pencil } from 'lucide-react'
import { CommunityEditor } from './CommunityEditor'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { FeedIcon } from '../components/ui/feed-icon'
import { ProfileHeader } from '../components/ui/profile-header'
import { CommunityAvatar } from './CommunityAvatar'
import { communityIcon } from './community-list'
import { getCommunityMembers, getCommunityPage, publishCommunityPost, setCommunitySubscription } from './community-data'
import type { CommunityMembers, CommunityProfile } from './community-data'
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
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const author = personName(feed.viewer)
  const [members, setMembers] = useState<CommunityMembers>()
  // Read again after the viewer subscribes or leaves, so they appear in the list or drop out of it.
  const [membersVersion, setMembersVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getCommunityMembers(initial.slug, controller.signal).then(setMembers).catch(() => undefined)
    return () => controller.abort()
  }, [initial.slug, membersVersion])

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
      setMembersVersion((current) => current + 1)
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
        avatar={<CommunityAvatar id={community.slug} icon={communityIcon(community.slug)} src={community.avatar_url} className="profile__avatar" />}
        actions={community.can_publish ? (
          <button className="profile__button profile__button--secondary" type="button" aria-haspopup="dialog" onClick={() => setEditing(true)}>
            <Pencil size={16} aria-hidden="true" />Редактировать
          </button>
        ) : (
          <button className="profile__button community__subscribe" type="button" disabled={subscribing} aria-pressed={community.subscribed} onClick={() => void toggleSubscription()}>
            {community.subscribed ? 'Отписаться' : 'Подписаться'}
          </button>
        )}
      />
      {editing && <CommunityEditor community={community} onChange={setCommunity} onClose={() => setEditing(false)} />}
      {notice && <p className="profile__notice m-0" role="status">{notice}</p>}
      <div className="community__layout">
        <Glass variant="regular" role="region" className="community__panel" aria-labelledby="community-live-posts">
          <header className="community__toolbar"><h2 id="community-live-posts" className="m-0">Публикации</h2></header>
          {community.can_publish && <Glass variant="regular" className="home__composer">
            <form className="home__composer-form" onSubmit={publish}>
              <CommunityAvatar id={community.slug} icon={communityIcon(community.slug)} src={community.avatar_url} />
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
          </Glass>

          <Glass variant="regular" role="region" className="community__panel" aria-labelledby="community-friends">
            <h2 className="m-0" id="community-friends">Подписаны друзья <span>{members?.friends_total ?? 0}</span></h2>
            {members && members.friends.length > 0 ? (
              <div className="community__friends">
                <div className="community__stack">
                  {members.friends.slice(0, 5).map((friend) => <ChatAvatar key={friend.id} name={personName(friend)} src={friend.avatar_url} />)}
                </div>
                <p className="m-0">{members.friends.slice(0, 3).map((friend) => friend.first_name || friend.username).join(', ')}{members.friends_total > 3 ? ` и ещё ${members.friends_total - 3}` : ''}</p>
              </div>
            ) : <p className="community__empty m-0">{members ? 'Друзей среди подписчиков пока нет.' : 'Загружаем…'}</p>}
          </Glass>

          <Glass variant="regular" role="region" className="community__panel" aria-labelledby="community-subscribers">
            <h2 className="m-0" id="community-subscribers">Подписчики <span>{members?.total ?? community.members_count}</span></h2>
            {members && members.members.length > 0 ? (
              <ul className="community__people m-0 list-none p-0" role="list">
                {members.members.slice(0, 8).map((member) => (
                  <li key={member.id} title={personName(member)}>
                    <Link className="community__member" to={member.id === feed.viewer.id ? '/profile' : `/friends/${encodeURIComponent(member.id)}`}>
                      <ChatAvatar name={personName(member)} src={member.avatar_url} />
                      <span>{member.id === feed.viewer.id ? 'Вы' : member.first_name || member.username}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : members && <p className="community__empty m-0">Подписчиков пока нет.</p>}
          </Glass>
        </aside>
      </div>
    </section>
  )
}
