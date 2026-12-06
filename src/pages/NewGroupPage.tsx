import { useState } from 'react'
import { Link, useLoaderData, useNavigate } from 'react-router'
import { Button, Checkbox, Glass, Input } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { ListSearch } from './ChatListPage'
import { createGroup } from './group-api'
import { clearCache } from '../app/loader-cache'
import { normalizeSearch, personName } from './messenger-api'
import type { loadUsers } from './messenger-api'

/** Pick a name and the people, and the group is created with you as its owner. */
export function NewGroupPage() {
  const users = useLoaderData<typeof loadUsers>()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const search = normalizeSearch(query)
  const matches = users.filter((user) => normalizeSearch(`${personName(user)} ${user.username}`).includes(search))
  const ready = title.trim().length > 0 && selected.size > 0

  function toggle(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function create() {
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const group = await createGroup(title.trim(), [...selected])
      clearCache('chat')
      void navigate(`/messenger/${group.id}`)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось создать группу.')
      setBusy(false)
    }
  }

  return (
    <section className="chat-list chat-list--filterable group-create" aria-labelledby="group-title">
      <div className="chat-list__toolbar">
        <h1 id="group-title" className="chat-list__heading m-0 text-base font-semibold">Новая группа</h1>
        <Link className="chat-list__return" to="/messenger">К чатам</Link>
      </div>
      <div className="group-create__fields">
        <Input
          className="group-create__title"
          size="lg"
          aria-label="Название группы"
          placeholder="Название группы"
          maxLength={100}
          autoComplete="off"
          value={title}
          onValueChange={setTitle}
        />
        <ListSearch label="Поиск участников" placeholder="Имя или @логин" value={query} onChange={setQuery} />
      </div>
      <Glass variant="regular" className="chat-list__results group-create__list">
        {matches.length === 0 ? (
          <p className="chat-list__notice" role="status">{users.length ? 'Пользователи не найдены.' : 'Пока некого добавить.'}</p>
        ) : (
          <ul className="chat-list__items m-0 list-none p-0" role="list">
            {matches.map((user) => (
              <li key={user.id}>
                <label className="group-create__row">
                  <Checkbox checked={selected.has(user.id)} onCheckedChange={(on) => toggle(user.id, on)} />
                  <ChatAvatar name={personName(user)} src={user.avatar_url} />
                  <span className="min-w-0">
                    <span className="chat-list__name block truncate font-semibold">{personName(user)}</span>
                    <span className="chat-list__preview block truncate">@{user.username}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </Glass>
      <div className="group-create__footer">
        {error && <p className="group-create__error m-0" role="alert">{error}</p>}
        {!error && !ready && <p className="group-create__hint m-0">{title.trim() ? 'Отметьте хотя бы одного участника.' : 'Введите название и отметьте участников.'}</p>}
        <Button variant="filled" size="lg" disabled={!ready} loading={busy} onClick={() => void create()}>
          {selected.size ? `Создать группу · ${selected.size}` : 'Создать группу'}
        </Button>
      </div>
    </section>
  )
}
