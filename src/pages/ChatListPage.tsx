import { ChatAvatar } from '../components/ui/chat-avatar'
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { Link, Outlet, useFetcher, useLoaderData, useNavigate, useOutletContext, useRevalidator } from 'react-router'
import { Button, SearchField } from 'glisse'
import { UsersRound } from 'lucide-react'
import { ReadReceipt } from '../components/ui/read-receipt'
import { readChatDraft } from './chat-drafts'
import { useTyping } from './use-typing'
import { usePresence } from './use-chat-presence'
import { getChatSummaries, messagePreview, messageTime, normalizeSearch, personName } from './messenger-api'
import type { ChatSummary, loadChats, loadUsers, Person } from './messenger-api'
import type { MessengerSocket } from './messenger-socket'
import './messenger-page.css'
import { useE2E } from '../app/e2e'
import { E2EPanel } from './E2EPanel'

export type MessengerState = {
  chatSearch: string
  setChatSearch: Dispatch<SetStateAction<string>>
  socket: MessengerSocket
  realtimeUnavailable: boolean
}

export function MessengerLayout() {
  const [chatSearch, setChatSearch] = useState('')
  const socket = useOutletContext<MessengerSocket>()

  const status = useSyncExternalStore(socket.subscribeStatus, socket.getStatus)
  const realtimeUnavailable = status === 'limited' || status === 'stopped'
  const notice = status === 'limited' ? 'Лимит подключений достигнут. История чатов доступна.'
    : status === 'stopped' ? 'Обновления в реальном времени недоступны.'
    : status === 'reconnecting' ? 'Восстанавливаем соединение…' : undefined

  return (
    <div className="messenger" data-connection-notice={Boolean(notice)}>
      {/* Always there, often empty: the chats keep the second row of the grid. */}
      <div className="messenger__notices">
        {notice && <p className="messenger__connection" role="status">{notice}</p>}
        <E2EPanel />
      </div>
      <Outlet context={{ chatSearch, setChatSearch, socket, realtimeUnavailable } satisfies MessengerState} />
    </div>
  )
}

export function ListSearch({ label, placeholder, value, onChange }: {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <SearchField
      className="chat-list__search"
      size="lg"
      aria-label={label}
      placeholder={placeholder}
      autoComplete="off"
      value={value}
      onValueChange={onChange}
    />
  )
}

export function ChatListPage() {
  const { chats, users } = useLoaderData<typeof loadChats>()
  const { chatSearch, setChatSearch, socket } = useOutletContext<MessengerState>()
  const typing = useTyping(socket)
  const presence = usePresence(socket)
  // Previews of encrypted messages show once they are decrypted.
  useE2E()
  // A direct chat shows whether the person in it is online; a group shows no dot.
  const isOnline = (chat: ChatSummary) => {
    if (!chat.peer) return false
    return presence.get(chat.peer.id) ?? chat.members.some(({ user_id, is_online }) => user_id === chat.peer?.id && is_online)
  }
  const navigate = useNavigate()
  const [live, setLive] = useState<{ source: ChatSummary[]; chats: ChatSummary[] }>()
  const refresh = useEffectEvent(async (signal: AbortSignal) => {
    const latest = await getChatSummaries(users, signal)
    if (!signal.aborted) setLive({ source: chats, chats: latest })
  })

  useEffect(() => {
    let timer: number | undefined
    let request: AbortController | undefined
    let refreshQueued = false
    function scheduleRefresh() {
      if (request) {
        refreshQueued = true
        return
      }
      if (timer === undefined) {
        timer = window.setTimeout(() => {
          timer = undefined
          const controller = new AbortController()
          request = controller
          void refresh(controller.signal).catch(() => { /* The next socket event resyncs the list. */ }).finally(() => {
            if (controller.signal.aborted) return
            request = undefined
            if (refreshQueued) {
              refreshQueued = false
              scheduleRefresh()
            }
          })
        }, 100)
      }
    }
    const unsubscribe = socket.subscribe(scheduleRefresh)
    const unsubscribeChanged = socket.subscribeChatChanged(scheduleRefresh)
    const unsubscribeRead = socket.subscribeRead(scheduleRefresh)
    return () => {
      unsubscribe()
      unsubscribeChanged()
      unsubscribeRead()
      window.clearTimeout(timer)
      request?.abort()
    }
  }, [socket])

  const search = normalizeSearch(chatSearch)
  const filtered = (live?.source === chats ? live.chats : chats).filter((chat) =>
    normalizeSearch(chat.title).includes(search) ||
    chat.members.some(({ user_id, user }) =>
      user_id !== chat.currentUserId && normalizeSearch(user.username).includes(search),
    ),
  ).sort((a, b) =>
    (b.last_message?.id ?? '').localeCompare(a.last_message?.id ?? '') || b.id.localeCompare(a.id),
  )
  const matchingUsers = search && filtered.length === 0
    ? users.filter((user) => normalizeSearch(user.username).includes(search))
    : []

  return (
    <nav className="chat-list chat-list--filterable chat-list--chats" aria-label="Чаты">
      <div className="chat-list__search-area">
        <div className="chat-list__search-row">
          <ListSearch label="Поиск чатов и пользователей" placeholder="Чат или @логин" value={chatSearch} onChange={setChatSearch} />
          <Button
            className="chat-list__new-group"
            size="lg"
            aria-label="Новая группа"
            title="Новая группа"
            onClick={() => void navigate('/messenger/group')}
            icon={<UsersRound aria-hidden="true" />}
          />
        </div>
      </div>
      <div className="chat-list__results" role="region" aria-label="Список чатов" tabIndex={0}>
        {matchingUsers.length > 0 && (
          <>
            <h2 className="chat-list__directory-title m-0">Пользователи</h2>
            <PeopleResults users={matchingUsers} />
          </>
        )}
        {filtered.length === 0 && matchingUsers.length === 0 && (
          <p className="chat-list__notice" role="status">
            {search ? 'Чаты и пользователи не найдены.' : 'У вас пока нет чатов.'}
          </p>
        )}
        {filtered.length > 0 && (
          <div className="chat-list__panel">
            <ul className="chat-list__items m-0 list-none p-0" role="list">
              {filtered.map((chat) => {
                const latest = chat.last_message
                const draft = readChatDraft(chat.currentUserId, chat.id).text.trim()
                const outgoing = latest && latest.sender_id === chat.currentUserId
                return (
                  <li key={chat.id}>
                    <Link className="chat-list__link" to={chat.id}>
                      <ChatAvatar name={chat.title} src={chat.peer?.avatar_url} group={chat.type === 'group'} online={isOnline(chat)} />
                      <span className="min-w-0">
                        <span className="chat-list__row-heading">
                          <span className="chat-list__name truncate font-semibold">{chat.title}</span>
                          {latest && (
                            <span className="chat-list__metadata inline-flex items-center gap-1 tabular-nums">
                              {!draft && outgoing && <ReadReceipt className="chat-list__receipt" read={latest.is_read} />}
                              <time dateTime={latest.created_at}>{messageTime(latest.created_at)}</time>
                            </span>
                          )}
                        </span>
                        <span className="chat-list__row-footer">
                          <span className="chat-list__preview block truncate">
                            {[...(typing.get(chat.id)?.keys() ?? [])].some((id) => id !== chat.currentUserId) ? (
                            <span className="chat-list__typing">печатает…</span>
                          ) : draft ? (
                              <><span className="chat-list__draft">Черновик:</span> {draft}</>
                            ) : (
                              <>{outgoing && <span className="chat-list__you">Вы: </span>}{!outgoing && chat.type === 'group' && latest && <span className="chat-list__you">{chat.members.find(({ user_id }) => user_id === latest.sender_id)?.user.first_name ?? 'Участник'}: </span>}{messagePreview(latest)}</>
                            )}
                          </span>
                          {!!chat.unread_count && <span className="chat-list__unread" aria-label={`Непрочитанных: ${chat.unread_count}`}>{chat.unread_count > 99 ? '99+' : chat.unread_count}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </nav>
  )
}

export function NewChatPage() {
  const users = useLoaderData<typeof loadUsers>()
  const [query, setQuery] = useState('')
  const search = normalizeSearch(query)
  const matches = users.filter((user) =>
    normalizeSearch(`${personName(user)} ${user.username}`).includes(search),
  )

  return (
    <section className="chat-list chat-list--filterable" aria-labelledby="people-title">
      <div className="chat-list__toolbar">
        <h1 id="people-title" className="chat-list__heading m-0 text-base font-semibold">Новый чат</h1>
        <Link className="chat-list__return" to="/messenger/group">Создать группу</Link>
      </div>
      <ListSearch label="Поиск пользователей" placeholder="Имя или @логин" value={query} onChange={setQuery} />
      <div className="chat-list__results">
        {matches.length === 0 ? (
          <p className="chat-list__notice" role="status">{users.length ? 'Пользователи не найдены.' : 'Пока не с кем начать переписку.'}</p>
        ) : (
          <PeopleResults users={matches} />
        )}
      </div>
    </section>
  )
}

function PeopleResults({ users }: { users: Person[] }) {
  const newChat = useFetcher<{ error: string }>()
  const busy = newChat.state !== 'idle'

  return (
    <newChat.Form method="post" action="/messenger/new" aria-busy={busy}>
      {newChat.data?.error && <p className="chat-list__feedback" role="alert">{newChat.data.error}</p>}
      <div className="chat-list__panel">
        <ul className="chat-list__items chat-list__items--people m-0 list-none p-0" role="list">
          {users.map((user) => (
            <li key={user.id}>
              <button className="chat-list__link" type="submit" name="userId" value={user.id} disabled={busy}>
                <ChatAvatar name={personName(user)} src={user.avatar_url} />
                <span className="min-w-0">
                  <span className="chat-list__name block truncate font-semibold">{personName(user)}</span>
                  <span className="chat-list__preview block truncate">@{user.username}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </newChat.Form>
  )
}

export function MessengerErrorPage() {
  const retry = useRevalidator()

  return (
    <section className="chat-list chat-list__notice">
      <h1 className="chat-list__heading">Чаты недоступны</h1>
      <p>Попробуйте загрузить переписку ещё раз.</p>
      <button className="chat-list__action" type="button" disabled={retry.state !== 'idle'} onClick={() => void retry.revalidate()}>
        Повторить
      </button>
      <Link className="chat-list__return" to="/messenger">К чатам</Link>
    </section>
  )
}
