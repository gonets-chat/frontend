import { useEffect, useRef, useState } from 'react'
import { isRouteErrorResponse, Link, useLoaderData, useRevalidator, useRouteError, useSearchParams } from 'react-router'
import { Glass, SearchField } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { FeedIcon } from '../components/ui/feed-icon'
import { ProfileHeader } from '../components/ui/profile-header'
import { LiveCommunity } from './LiveCommunity'
import { CommunityAvatar } from './CommunityAvatar'
import { PostCard } from './FeedPostCard'
import type { loadCommunity } from './community-data'
import { readFeed, updateFeedStorage } from './home-feed'
import type { FeedState } from './home-feed'
import { personName } from './messenger-api'
import './community-page.css'

const publicationTabs = [
  { id: 'posts', label: 'Посты' },
  { id: 'clips', label: 'Клипы' },
  { id: 'videos', label: 'Видео' },
] as const

const shortcuts = [
  { id: 'photos', label: 'Фото', icon: 'image' },
  { id: 'discussions', label: 'Обсуждения', icon: 'comment' },
  { id: 'articles', label: 'Статьи', icon: 'article' },
] as const

export function CommunityPage() {
  const data = useLoaderData<typeof loadCommunity>()
  if (data.live) return <LiveCommunity key={data.feed.viewer.id + ':' + data.community.slug} initial={data.community} feed={data.feed} />
  return <Community key={data.viewer.id + ':' + data.community.id} {...data} />
}

function Community({ community, info, photo, posts, viewer }: Extract<Awaited<ReturnType<typeof loadCommunity>>, { live: false }>) {
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const storageKey = 'gonets-feed-v1:' + viewer.id
  const [state, setState] = useState(() => readFeed(storageKey))
  const [notice, setNotice] = useState('')
  const section = params.get('section')
  const panel = useRef<HTMLDivElement>(null)
  const previousSection = useRef(section)
  const activeTab = publicationTabs.find(({ id }) => id === section) ?? publicationTabs[0]
  const shortcut = shortcuts.find(({ id }) => id === section)
  const inCart = section === 'cart'
  const showPosts = !inCart && !shortcut && activeTab.id === 'posts'
  const subscribed = state.subscriptions?.includes(community.id) ?? false
  const name = personName(viewer)
  const needle = query.trim().toLocaleLowerCase('ru-RU')
  const filtered = posts.filter((post) => post.text.toLocaleLowerCase('ru-RU').includes(needle))

  useEffect(() => {
    if (section === previousSection.current) return
    previousSection.current = section
    const content = panel.current
    const viewport = content?.closest('main')?.getBoundingClientRect()
    if (content && viewport && content.getBoundingClientRect().top < viewport.top) {
      content.scrollIntoView({ block: 'start' })
      content.focus({ preventScroll: true })
    }
  }, [section])

  function save(update: (current: FeedState) => FeedState) {
    const { state: next, persisted } = updateFeedStorage(storageKey, state, update)
    setState(next)
    setNotice(persisted ? '' : 'Сохранить изменения в браузере не удалось.')
  }

  function toggleSubscription() {
    save((current) => {
      const subscriptions = current.subscriptions ?? []
      return {
        ...current,
        subscriptions: subscriptions.includes(community.id)
          ? subscriptions.filter((id) => id !== community.id)
          : [...subscriptions, community.id],
      }
    })
  }

  function renderPosts(discussions = false) {
    return (
      <div className="home__posts">
        {(discussions ? posts : filtered).map((post) => (
          <PostCard
            key={post.id}
            post={post}
            activity={state.activity[post.id] ?? {}}
            author={name}
            showComments={discussions}
            onChange={(update) => save((current) => ({
              ...current, activity: { ...current.activity, [post.id]: update(current.activity[post.id] ?? {}) },
            }))}
          />
        ))}
        {!discussions && !filtered.length && <p className="community__empty m-0">По этому запросу ничего не найдено.</p>}
      </div>
    )
  }

  return (
    <section className="profile community" aria-labelledby="profile-name">
      <ProfileHeader
        glass
        name={community.name}
        detail={info.category + ' · Демо-сообщество'}
        avatar={<CommunityAvatar id={community.id} icon={community.icon} className="profile__avatar" />}
        actions={<button className="profile__button community__subscribe" type="button" aria-pressed={subscribed} onClick={toggleSubscription}>{subscribed ? 'Вы подписаны' : 'Подписаться'}</button>}
      />
      {notice && <p className="profile__notice m-0" role="status">{notice}</p>}

      <div className="community__layout">
        <Glass ref={panel} variant="regular" role="region" tabIndex={-1} className="community__panel" aria-label={inCart ? 'Корзина' : shortcut?.label ?? activeTab.label}>
          <div className="community__toolbar">
            <nav className="community__tabs" aria-label="Публикации сообщества">
              {publicationTabs.map(({ id, label }) => (
                <Link key={id} to={id === 'posts' ? '.' : '?section=' + id} defaultShouldRevalidate={false} aria-current={!shortcut && !inCart && activeTab.id === id ? 'page' : undefined}>{label}</Link>
              ))}
            </nav>
            {showPosts && (
              <SearchField className="community__search" size="sm" aria-label="Поиск по постам" placeholder="Поиск по постам" value={query} onValueChange={setQuery} />
            )}
          </div>

          {showPosts && renderPosts()}
          {!shortcut && !inCart && activeTab.id === 'clips' && <p className="community__empty m-0">Клипов пока нет.</p>}
          {!shortcut && !inCart && activeTab.id === 'videos' && <p className="community__empty m-0">Видео пока нет.</p>}
          {inCart && <p className="community__empty m-0">Корзина пока пуста.</p>}
          {shortcut?.id === 'photos' && (photo ? (
            <figure className="community__photo m-0">
              <a href={photo.image} target="_blank" rel="noreferrer" aria-label={'Открыть фото: ' + photo.imageAlt}>
                <img className="home__post-image" src={photo.image} alt={photo.imageAlt} width={1000} height={563} />
              </a>
              <figcaption>{photo.imageAlt}</figcaption>
            </figure>
          ) : <p className="community__empty m-0">Фотографий пока нет.</p>)}
          {shortcut?.id === 'discussions' && renderPosts(true)}
          {shortcut?.id === 'articles' && (
            <article className="home__post community__article">
              <h2 className="m-0">{info.article.title}</h2>
              <p className="m-0">{info.article.text}</p>
            </article>
          )}
        </Glass>

        <aside className="community__sidebar" aria-label="О сообществе">
          <Glass variant="regular" className="community__panel">
            <nav className="community__shortcuts" aria-label="Разделы сообщества">
              {shortcuts.map(({ id, label, icon }) => (
                <Link key={id} to={'?section=' + id} defaultShouldRevalidate={false} aria-current={shortcut?.id === id ? 'page' : undefined}>
                  <span className="community__shortcut-icon"><FeedIcon kind={icon} /></span>
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
          </Glass>

          <Glass variant="regular" className="community__panel community__panel--link">
            <Link className="community__cart" to="?section=cart" defaultShouldRevalidate={false} aria-current={inCart ? 'page' : undefined}>
              <FeedIcon kind="cart" />
              <span>Корзина</span>
            </Link>
          </Glass>

          <Glass variant="regular" role="region" className="community__panel" aria-labelledby="community-friends">
            <h2 className="m-0" id="community-friends">Подписаны друзья <span>{info.friends.length}</span></h2>
            {info.friends.length ? (
              <div className="community__friends">
                <div className="community__stack">
                  {info.friends.map((friend) => <ChatAvatar key={friend} name={friend} />)}
                </div>
                <p className="m-0">{info.friends.join(', ')}</p>
              </div>
            ) : <p className="community__empty m-0">Друзей среди подписчиков пока нет.</p>}
          </Glass>

          <Glass variant="regular" role="region" className="community__panel" aria-labelledby="community-subscribers">
            <h2 className="m-0" id="community-subscribers">Подписчики <span>{info.subscribers.length + Number(subscribed)}</span></h2>
            <ul className="community__people m-0 list-none p-0" role="list">
              {subscribed && <li title={name}><ChatAvatar name={name} src={viewer.avatar_url} /><span>Вы</span></li>}
              {info.subscribers.map((subscriber) => (
                <li key={subscriber} title={subscriber}><ChatAvatar name={subscriber} /><span>{subscriber.split(' ')[0]}</span></li>
              ))}
            </ul>
          </Glass>

          <Glass variant="regular" role="region" className="community__panel" aria-labelledby="community-contacts">
            <h2 className="m-0" id="community-contacts">Контакты <span>1</span></h2>
            <div className="community__contact">
              <ChatAvatar name={info.contact.name} />
              <div className="min-w-0 wrap-anywhere">
                <p className="m-0">{info.contact.name}</p>
                <p className="m-0">{info.contact.role}</p>
              </div>
            </div>
          </Glass>
        </aside>
      </div>
    </section>
  )
}

export function CommunityErrorPage() {
  const error = useRouteError()
  const retry = useRevalidator()
  const missing = isRouteErrorResponse(error) && error.status === 404
  return (
    <section className="profile">
      <div className="profile__card profile__contacts">
        <h1 className="m-0">{missing ? 'Сообщество не найдено' : 'Сообщество недоступно'}</h1>
        <div className="mt-4 flex flex-wrap gap-3">
          {!missing && <button className="profile__button" type="button" disabled={retry.state !== 'idle'} onClick={() => void retry.revalidate()}>Повторить</button>}
          <Link className="profile__button" to="/">На главную</Link>
        </div>
      </div>
    </section>
  )
}
