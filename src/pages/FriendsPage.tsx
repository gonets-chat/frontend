import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Inbox, Search, Send, SlidersHorizontal } from 'lucide-react'
import { Link, useFetcher, useLoaderData, useNavigate, useNavigation, useRevalidator, useSearchParams } from 'react-router'
import { Checkbox, Glass, SegmentedControl, Select } from 'glisse'
import { ListSearch } from './ChatListPage'
import { normalizeSearch, personName } from './messenger-api'
import type { Person } from './messenger-api'
import { FriendActions } from './FriendActions'
import { searchPeople } from './friends-api'
import type { FriendPerson, loadFriends } from './friends-api'
import { useChatPresence } from './use-chat-presence'
import './friends-page.css'

const names = new Intl.Collator('ru')
const discoverPath = '/friends?view=discover'
const onlinePath = '/friends?view=online'
const openChatFormId = 'friends-open-chat'
const requestsPath = '/friends?view=requests'
const sectionPaths = { contacts: '/friends', online: onlinePath, requests: requestsPath }
const sectionTitles = { contacts: 'Мои друзья', online: 'Онлайн', discover: 'Поиск людей', requests: 'Заявки' }

export function FriendsPage() {
  const { friends, incoming, outgoing } = useLoaderData<typeof loadFriends>()
  const [params] = useSearchParams()
  const navigation = useNavigation()
  // A tab on its way counts as chosen already: the tabs answer the click, not the network.
  const pending = navigation.location?.pathname === '/friends' ? new URLSearchParams(navigation.location.search) : undefined
  const view = (pending ?? params).get('view')
  const section = view === 'discover' || view === 'online' || view === 'requests' ? view : 'contacts'
  const navigate = useNavigate()
  const [queries, setQueries] = useState({ contacts: '', online: '', discover: '', requests: '' })
  const [bySurname, setBySurname] = useState(false)
  const [withPhoto, setWithPhoto] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const presence = useChatPresence('friends')
  const opening = useFetcher<{ error: string }>()
  const busy = opening.state !== 'idle'
  const friendIds = new Set(friends.map(({ id }) => id))
  const isOnline = (user: FriendPerson) => friendIds.has(user.id) && (presence.get(user.id) ?? user.is_online)
  const online = friends.filter(isOnline)
  const query = normalizeSearch(queries[section])
  const people = [...(section === 'online' ? online : friends)].filter((user) =>
    (!withPhoto || Boolean(user.avatar_url)) && (
      normalizeSearch(personName(user)).includes(query) || normalizeSearch(user.username).includes(query)
    ),
  ).sort((a, b) => names.compare(bySurname ? a.second_name || personName(a) : personName(a), bySurname ? b.second_name || personName(b) : personName(b)))

  // The same sorting and photo filter: in the side card on a computer, under the search field on a phone.
  function filterControls(sortId: string) {
    return <>
      <div className="friends__sort">
        <label htmlFor={sortId}>Сортировка</label>
        <Select
          id={sortId}
          items={[{ value: 'name', label: 'По имени' }, { value: 'surname', label: 'По фамилии' }]}
          value={bySurname ? 'surname' : 'name'}
          onValueChange={(value) => setBySurname(value === 'surname')}
        />
      </div>
      <label className="friends__photo-filter">
        <Checkbox checked={withPhoto} onCheckedChange={setWithPhoto} />
        Только с фото
      </label>
    </>
  }

  function rows(items: FriendPerson[], search = false) {
    return <ul className="friends__people m-0 list-none p-0" role="list">
      {items.map((user) => (
        <li className="friends__row" key={user.id}>
          <FriendIdentity person={user} online={isOnline(user)} />
          <div className="friends__row-actions flex min-w-0 flex-wrap items-center justify-end gap-2">
            <FriendActions userId={user.id} friendship={user.friendship} search={search} />
            <WriteAction person={user} busy={busy} compact={user.friendship.status !== 'unavailable'} />
          </div>
        </li>
      ))}
    </ul>
  }

  return (
    <section className="friends" aria-label="Друзья">
      {opening.data?.error && <p className="friends__error" role="alert">{opening.data.error}</p>}
      <opening.Form id={openChatFormId} method="post" action="/messenger/new" />
      <div className="friends__layout" aria-busy={busy}>
        <section className="friends__main" aria-labelledby="friends-list-title">
          <Glass variant="regular" className="friends__main-surface">
            <div className="friends__heading">
              <h1 id="friends-list-title" className="sr-only">{sectionTitles[section]}</h1>
              <SegmentedControl
                className="friends__sections"
                aria-label="Разделы вкладки «Друзья»"
                value={section === 'discover' ? null : section}
                onValueChange={(value) => void navigate(sectionPaths[value as keyof typeof sectionPaths])}
                items={[
                  { value: 'contacts', label: <>Друзья<TabCount value={friends.length} /></> },
                  { value: 'online', label: <>Онлайн<TabCount value={online.length} /></> },
                  { value: 'requests', label: <>Заявки<TabCount value={incoming.length + outgoing.length} /></> },
                ]}
              />
              {section !== 'discover' && (
                <Link className="friends__find friends__find--discover" to={discoverPath} aria-label="Найти людей">
                  <Search size={18} aria-hidden="true" />
                  <span>Найти людей</span>
                </Link>
              )}
            </div>
            {section !== 'requests' && <div className="friends__search-row">
              <ListSearch
                label="Поиск пользователей"
                placeholder="Имя или @логин"
                value={queries[section]}
                onChange={(value) => setQueries((current) => ({ ...current, [section]: value.slice(0, 100) }))}
              />
              <button
                className="friends__filters-toggle"
                type="button"
                aria-label="Фильтры"
                title="Фильтры"
                aria-expanded={filtersOpen}
                aria-controls="friends-filters-inline"
                onClick={() => setFiltersOpen(!filtersOpen)}
              >
                <SlidersHorizontal size={18} aria-hidden="true" />
              </button>
            </div>}
            {section !== 'requests' && filtersOpen && (
              <div id="friends-filters-inline" className="friends__filters-inline">{filterControls('friends-sort-inline')}</div>
            )}
            {section === 'discover' ? (
              <SearchPeople query={queries.discover.trim()} withPhoto={withPhoto} sortBy={bySurname ? 'surname' : 'name'} renderRows={(items) => rows(items, true)} />
            ) : section === 'requests' ? (
              <div className="friends__groups">
                <RequestGroup id="friends-incoming" title="Входящие" icon={<Inbox aria-hidden="true" />} empty="Новых заявок пока нет" count={incoming.length}>
                  {rows(incoming)}
                </RequestGroup>
                <RequestGroup id="friends-outgoing" title="Исходящие" icon={<Send aria-hidden="true" />} empty="Вы никому не отправляли заявки" count={outgoing.length}>
                  {rows(outgoing)}
                </RequestGroup>
              </div>
            ) : people.length ? rows(people) : (
              <p className="friends__empty" role="status">
                {query || withPhoto ? 'Совпадений нет.' : section === 'online' ? 'Сейчас никого из друзей нет в сети.' : 'Здесь появятся друзья после принятия заявки.'}
              </p>
            )}
          </Glass>
        </section>

        {section !== 'requests' && <aside className="friends__sidebar" aria-label="Фильтры">
          <section aria-labelledby="friends-filters-title">
            <Glass variant="regular" className="friends__filters">
              <h2 id="friends-filters-title" className="friends__subtitle m-0">Фильтры</h2>
              {filterControls('friends-sort')}
            </Glass>
          </section>
        </aside>}
      </div>
    </section>
  )
}

function RequestGroup({ id, title, icon, empty, count, children }: {
  id: string; title: string; icon: ReactNode; empty: string; count: number; children: ReactNode
}) {
  return (
    <section className="friends__group" aria-labelledby={id}>
      <h2 id={id} className="friends__group-title">
        {title}
        {count > 0 && <span className="friends__tab-count">{count}</span>}
      </h2>
      {count ? children : <p className="friends__group-empty">{icon}{empty}</p>}
    </section>
  )
}

function TabCount({ value }: { value: number }) {
  return value ? <span className="friends__tab-count">{value}</span> : null
}

function SearchPeople({ query, withPhoto, sortBy, renderRows }: {
  query: string; withPhoto: boolean; sortBy: 'name' | 'surname'; renderRows: (people: FriendPerson[]) => ReactNode
}) {
  const key = JSON.stringify([query, withPhoto, sortBy])
  const [result, setResult] = useState<{ key: string; page: Awaited<ReturnType<typeof searchPeople>> }>()
  const [error, setError] = useState<{ key: string; message: string }>()
  const [attempt, setAttempt] = useState(0)
  const [loadingMore, setLoadingMore] = useState<string>()
  const work = useRef<AbortController>(undefined)
  const page = result?.key === key ? result.page : undefined
  const errorMessage = error?.key === key ? error.message : undefined

  useEffect(() => {
    const controller = new AbortController()
    work.current = controller
    const timer = window.setTimeout(() => {
      void searchPeople(query, withPhoto, sortBy, controller.signal).then((page) => {
        if (!controller.signal.aborted) {
          setError(undefined)
          setResult({ key, page })
        }
      }).catch(() => {
        if (!controller.signal.aborted) setError({ key, message: 'Не удалось найти людей.' })
      })
    }, query ? 220 : 0)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [query, withPhoto, sortBy, key, attempt])

  async function loadMore() {
    const signal = work.current?.signal
    if (!page?.next_after || !signal || loadingMore === key) return
    setLoadingMore(key)
    setError(undefined)
    try {
      const next = await searchPeople(query, withPhoto, sortBy, signal, page.next_after)
      if (!signal.aborted) {
        const items = new Map([...page.items, ...next.items].map((user) => [user.id, user]))
        setResult({ key, page: { items: [...items.values()], next_after: next.next_after } })
      }
    } catch {
      if (!signal.aborted) setError({ key, message: 'Не удалось загрузить следующую страницу.' })
    } finally {
      setLoadingMore((current) => current === key ? undefined : current)
    }
  }

  return (
    <>
      {errorMessage && <p className="friends__empty" role="status">{errorMessage} {!page && <button className="friends__find" type="button" onClick={() => {
        setError(undefined)
        setAttempt((current) => current + 1)
      }}>Повторить</button>}</p>}
      {page ? (page.items.length ? renderRows(page.items) : <p className="friends__empty">Совпадений нет.</p>)
        : !errorMessage && <p className="friends__empty" role="status">Ищем людей…</p>}
      {page?.next_after && <button className="friends__find self-start" type="button" disabled={loadingMore === key} onClick={() => void loadMore()}>Показать ещё</button>}
    </>
  )
}

function FriendIdentity({ person, online = false }: { person: Person; online?: boolean }) {
  const initials = [person.first_name, person.second_name].filter(Boolean).map((part) => Array.from(part)[0]).join('')
  return (
    <Link className="friends__person" to={`/friends/${encodeURIComponent(person.id)}`}>
      <span className="friends__avatar" aria-hidden="true">
        {initials.toLocaleUpperCase('ru-RU') || person.username[0].toUpperCase()}
        {person.avatar_url && <img src={person.avatar_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }} />}
        {online && <span className="friends__online" />}
      </span>
      <span className="min-w-0">
        <span className="friends__name block truncate">{personName(person)}</span>
        {online && <span className="sr-only">В сети</span>}
        <span className="friends__username block truncate">@{person.username}</span>
      </span>
    </Link>
  )
}

function WriteAction({ person, busy, compact }: { person: Person; busy: boolean; compact: boolean }) {
  const label = `Написать ${personName(person)}`
  const content = (
    <>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17H9l-4 3v-3a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5ZM8 9.5h8m-8 3h5" />
      </svg>
      {!compact && <span className="friends__write-label">Написать</span>}
    </>
  )
  return (
    <button className="friends__write" type="submit" form={openChatFormId} name="userId" value={person.id} disabled={busy} aria-label={label} title={label}>{content}</button>
  )
}

export function FriendsErrorPage() {
  const retry = useRevalidator()
  return (
    <section className="friends">
      <div className="friends__panel">
        <h1 className="friends__title">Друзья недоступны</h1>
        <button className="friends__find" type="button" disabled={retry.state !== 'idle'} onClick={() => void retry.revalidate()}>Повторить</button>
      </div>
    </section>
  )
}
