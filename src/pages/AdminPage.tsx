import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { isRouteErrorResponse, Link, useFetcher, useLoaderData, useNavigation, useRouteError, useSearchParams } from 'react-router'
import { Button, Glass, SearchField, SegmentedControl } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { adminPageSize, adminTabs } from './admin-api'
import type { ActAsGrant, AdminAuthor, AdminComment, AdminCommunity, AdminData, AdminPost, AdminStats, AdminTab, AdminUser } from './admin-api'
import { personName } from './messenger-api'
import './admin-page.css'

const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function when(date: string | null) {
  return date ? dateFormat.format(new Date(date)) : '—'
}

function Author({ author }: { author: AdminAuthor }) {
  return <Link className="admin__author" to={`/friends/${author.id}`}>{personName(author)} <span className="admin__muted">@{author.username}</span></Link>
}

/** A button that sends one change to the server; the list is read again after it. */
function Change({ kind, id, field, value, children, destructive = false }: {
  kind: 'user' | 'post' | 'comment' | 'community'
  id: string
  field: string
  value: boolean
  children: ReactNode
  destructive?: boolean
}) {
  const fetcher = useFetcher<{ error: string }>()
  return (
    <fetcher.Form method="post" className="admin__change">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={String(value)} />
      <Button type="submit" size="sm" destructive={destructive} loading={fetcher.state !== 'idle'}>{children}</Button>
      {fetcher.data?.error && <span className="admin__error" role="alert">{fetcher.data.error}</span>}
    </fetcher.Form>
  )
}

function Badge({ tone = 'muted', children }: { tone?: 'muted' | 'danger' | 'accent'; children: ReactNode }) {
  return <span className="admin__badge" data-tone={tone}>{children}</span>
}

function StatsView({ stats }: { stats: AdminStats }) {
  const tiles: [string, number, string?][] = [
    ['Пользователей', stats.users_total, `+${stats.users_new_day} за сутки, +${stats.users_new_week} за неделю`],
    ['Сейчас онлайн', stats.users_online],
    ['Заблокировано', stats.users_banned],
    ['Постов', stats.posts_total, `+${stats.posts_new_day} за сутки`],
    ['Комментариев', stats.comments_total],
    ['Сообщений', stats.messages_total, `+${stats.messages_new_day} за сутки`],
    ['Сообществ', stats.communities_total],
  ]
  return (
    <div className="admin__stats">
      {tiles.map(([label, value, hint]) => (
        <Glass key={label} variant="regular" className="admin__stat">
          <span className="admin__muted">{label}</span>
          <strong className="admin__stat-value">{value.toLocaleString('ru-RU')}</strong>
          {hint && <span className="admin__muted admin__small">{hint}</span>}
        </Glass>
      ))}
    </div>
  )
}

/** Who acted as which test account: every token the act-as key got, newest first. */
function ActAsLog({ grants }: { grants: ActAsGrant[] }) {
  return (
    <Glass variant="regular" className="admin__card" role="region" aria-labelledby="admin-act-as">
      <h2 id="admin-act-as" className="admin__subtitle m-0">Действия от имени тестовых аккаунтов</h2>
      {grants.length === 0 ? (
        <p className="admin__muted admin__small m-0">Токенов ещё не выдавали. Включается в .env: ACT_AS_ENABLED и ключ из make_act_as_key.</p>
      ) : (
        <ul className="admin__list">
          {grants.map((grant) => (
            <li key={grant.id} className="admin__row">
              <div className="admin__body">
                <span>@{grant.username}</span>
                <span className="admin__muted admin__small">
                  выдан {when(grant.created_at)} · до {when(grant.expires_at)}{grant.ip_address ? ` · с ${grant.ip_address}` : ''}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Glass>
  )
}

function UserRow({ user }: { user: AdminUser }) {
  return (
    <li className="admin__row">
      <ChatAvatar className="admin__avatar" name={personName(user)} src={user.avatar_url ?? undefined} />
      <div className="admin__body">
        <div className="admin__line">
          <Author author={user} />
          {user.is_admin && <Badge tone="accent">админ</Badge>}
          {user.banned_at && <Badge tone="danger">заблокирован</Badge>}
          {user.is_test && <Badge>тестовый</Badge>}
          {!user.email_verified_at && <Badge>почта не подтверждена</Badge>}
        </div>
        <span className="admin__muted admin__small">{user.email} · с {when(user.created_at)} · был(а) {when(user.last_seen_at)}</span>
      </div>
      <div className="admin__actions">
        <Change kind="user" id={user.id} field="banned" value={!user.banned_at} destructive={!user.banned_at}>
          {user.banned_at ? 'Разблокировать' : 'Заблокировать'}
        </Change>
        <Change kind="user" id={user.id} field="is_admin" value={!user.is_admin}>
          {user.is_admin ? 'Снять админа' : 'Сделать админом'}
        </Change>
        <Change kind="user" id={user.id} field="is_test" value={!user.is_test}>
          {user.is_test ? 'Не тестовый' : 'Сделать тестовым'}
        </Change>
      </div>
    </li>
  )
}

function PostRow({ post }: { post: AdminPost }) {
  return (
    <li className="admin__row" data-deleted={post.is_deleted || undefined}>
      <div className="admin__body">
        <div className="admin__line">
          <Author author={post.author} />
          {post.community && <Link className="admin__muted" to={`/communities/${post.community.slug}`}>в «{post.community.name}»</Link>}
          {post.is_deleted && <Badge tone="danger">удалён</Badge>}
        </div>
        {post.title && <strong>{post.title}</strong>}
        <p className="admin__text">{post.content}</p>
        <span className="admin__muted admin__small">{when(post.created_at)} · ♥ {post.likes_count} · 💬 {post.comments_count}</span>
      </div>
      <div className="admin__actions">
        <Change kind="post" id={post.id} field="is_deleted" value={!post.is_deleted} destructive={!post.is_deleted}>
          {post.is_deleted ? 'Восстановить' : 'Удалить'}
        </Change>
      </div>
    </li>
  )
}

function CommentRow({ comment }: { comment: AdminComment }) {
  return (
    <li className="admin__row" data-deleted={comment.is_deleted || undefined}>
      <div className="admin__body">
        <div className="admin__line">
          <Author author={comment.author} />
          {comment.is_deleted && <Badge tone="danger">удалён</Badge>}
        </div>
        <p className="admin__text">{comment.content}</p>
        <span className="admin__muted admin__small">{when(comment.created_at)}</span>
      </div>
      <div className="admin__actions">
        <Change kind="comment" id={comment.id} field="is_deleted" value={!comment.is_deleted} destructive={!comment.is_deleted}>
          {comment.is_deleted ? 'Восстановить' : 'Удалить'}
        </Change>
      </div>
    </li>
  )
}

function CommunityRow({ community }: { community: AdminCommunity }) {
  return (
    <li className="admin__row" data-deleted={community.is_deleted || undefined}>
      <div className="admin__body">
        <div className="admin__line">
          <Link className="admin__author" to={`/communities/${community.slug}`}>{community.name}</Link>
          {community.is_verified && <Badge tone="accent">✓ подтверждено</Badge>}
          {community.is_private && <Badge>закрытое</Badge>}
          {community.is_deleted && <Badge tone="danger">удалено</Badge>}
        </div>
        <span className="admin__muted admin__small">
          Владелец <Author author={community.owner} /> · {community.members_count} подписчиков · {community.posts_count} постов
          {community.category && ` · ${community.category}`}
        </span>
      </div>
      <div className="admin__actions">
        <Change kind="community" id={community.id} field="is_verified" value={!community.is_verified}>
          {community.is_verified ? 'Снять галочку' : 'Подтвердить'}
        </Change>
        <Change kind="community" id={community.id} field="is_deleted" value={!community.is_deleted} destructive={!community.is_deleted}>
          {community.is_deleted ? 'Восстановить' : 'Удалить'}
        </Change>
      </div>
    </li>
  )
}

function rows(data: Exclude<AdminData, { tab: 'stats' }>) {
  switch (data.tab) {
    case 'users': return data.page.items.map((user) => <UserRow key={user.id} user={user} />)
    case 'posts': return data.page.items.map((post) => <PostRow key={post.id} post={post} />)
    case 'comments': return data.page.items.map((comment) => <CommentRow key={comment.id} comment={comment} />)
    case 'communities': return data.page.items.map((community) => <CommunityRow key={community.id} community={community} />)
  }
}

const searchHints: Record<Exclude<AdminTab, 'stats'>, string> = {
  users: 'Логин, имя или почта',
  posts: 'Текст поста или логин автора',
  comments: 'Текст комментария или логин автора',
  communities: 'Название или адрес сообщества',
}

/** Typing in the search reads the list again a moment after the last key. */
function useSearch(params: URLSearchParams, setParams: ReturnType<typeof useSearchParams>[1]) {
  const current = params.get('q') ?? ''
  const [query, setQuery] = useState(current)
  const [source, setSource] = useState(current)
  if (source !== current) {
    setSource(current)
    setQuery(current)
  }
  useEffect(() => {
    if (query.trim() === current.trim()) return
    const timer = window.setTimeout(() => {
      setParams((previous) => {
        const next = new URLSearchParams(previous)
        if (query.trim()) next.set('q', query.trim())
        else next.delete('q')
        next.delete('offset')
        return next
      }, { replace: true })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [query, current, setParams])
  return [query, setQuery] as const
}

/** The admin panel: numbers, people, posts, comments and communities, with moderation buttons. */
export function AdminPage() {
  const data = useLoaderData<AdminData>()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useSearch(params, setParams)
  const busy = useNavigation().state === 'loading'
  const offset = Number(params.get('offset')) || 0
  const deleted = params.get('deleted') ?? 'all'
  const tabs = useRef<HTMLDivElement>(null)

  // On a phone the tabs scroll sideways: keep the open one in sight.
  useEffect(() => {
    tabs.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [data.tab])

  const go = (changes: Record<string, string | null>) => setParams((previous) => {
    const next = new URLSearchParams(previous)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    return next
  })

  return (
    <section className="admin" aria-labelledby="admin-title" aria-busy={busy}>
      <h1 id="admin-title" className="admin__title">Админ-панель</h1>
      <div className="admin__tabs-scroll" ref={tabs}>
        <SegmentedControl
          className="admin__tabs"
          aria-label="Разделы админ-панели"
          value={data.tab}
          onValueChange={(tab) => setParams({ tab })}
          items={adminTabs}
        />
      </div>

      {data.tab === 'stats' ? <>
        <StatsView stats={data.stats} />
        <ActAsLog grants={data.grants} />
      </> : (
        <Glass variant="regular" className="admin__card">
          <div className="admin__filters">
            <SearchField
              className="admin__search"
              aria-label="Поиск"
              placeholder={searchHints[data.tab]}
              autoComplete="off"
              value={query}
              onValueChange={setQuery}
            />
            {(data.tab === 'posts' || data.tab === 'comments') && (
              <SegmentedControl
                aria-label="Какие показать"
                size="sm"
                value={deleted}
                onValueChange={(value) => go({ deleted: value === 'all' ? null : value, offset: null })}
                items={[{ value: 'all', label: 'Все' }, { value: 'false', label: 'Видимые' }, { value: 'true', label: 'Удалённые' }]}
              />
            )}
          </div>
          <p className="admin__muted admin__small m-0">Найдено: {data.page.total}</p>
          {data.page.items.length ? <ul className="admin__list">{rows(data)}</ul> : <p className="admin__muted">Ничего не найдено.</p>}
          {data.page.total > adminPageSize && (
            <div className="admin__pager">
              <Button size="sm" disabled={offset === 0} onClick={() => go({ offset: offset > adminPageSize ? String(offset - adminPageSize) : null })}>Назад</Button>
              <span className="admin__muted admin__small">{offset + 1}–{Math.min(offset + adminPageSize, data.page.total)} из {data.page.total}</span>
              <Button size="sm" disabled={offset + adminPageSize >= data.page.total} onClick={() => go({ offset: String(offset + adminPageSize) })}>Дальше</Button>
            </div>
          )}
        </Glass>
      )}
    </section>
  )
}

export function AdminErrorPage() {
  const error = useRouteError()
  const forbidden = isRouteErrorResponse(error) && error.status === 403
  return (
    <section className="admin">
      <Glass variant="regular" className="admin__card">
        <h1 className="admin__title m-0">{forbidden ? 'Нет доступа' : 'Админ-панель недоступна'}</h1>
        <p className="admin__muted">{forbidden ? 'Этот раздел только для администраторов.' : 'Не удалось загрузить данные. Попробуйте позже.'}</p>
        <Link to="/">На главную</Link>
      </Glass>
    </section>
  )
}
