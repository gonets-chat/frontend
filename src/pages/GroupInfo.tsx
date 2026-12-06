import { useEffect, useState } from 'react'
import { useNavigate, useRevalidator } from 'react-router'
import { clearCache } from '../app/loader-cache'
import { Button, Checkbox, Input, Modal, SearchField } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { addGroupMembers, removeGroupMember, renameGroup } from './group-api'
import { apiRequest, normalizeSearch, personName } from './messenger-api'
import type { ChatSummary, Person } from './messenger-api'

type Role = NonNullable<ChatSummary['members'][number]['role']>
const roleLabels: Record<Role, string> = { owner: 'Владелец', admin: 'Админ', member: '' }

/** Who is in a group, with what the viewer is allowed to do about it. */
export function GroupInfo({ chat, onlineIds, onClose }: { chat: ChatSummary; onlineIds: Set<string>; onClose: () => void }) {
  const navigate = useNavigate()
  const revalidator = useRevalidator()
  const [view, setView] = useState<'info' | 'add' | 'leave'>('info')
  const [title, setTitle] = useState(chat.title)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [candidates, setCandidates] = useState<Person[]>()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Set<string>>(() => new Set())

  const me = chat.members.find((member) => member.user_id === chat.currentUserId)
  const manager = me?.role === 'owner' || me?.role === 'admin'
  const canRemove = (role: Role | undefined, id: string) =>
    id !== chat.currentUserId && (me?.role === 'owner' || (me?.role === 'admin' && role !== 'owner' && role !== 'admin'))

  useEffect(() => {
    if (view !== 'add') return
    const controller = new AbortController()
    apiRequest<Person[]>('/users', { signal: controller.signal }).then(setCandidates).catch(() => {
      if (!controller.signal.aborted) setError('Не удалось загрузить список людей.')
    })
    return () => controller.abort()
  }, [view])

  async function run(task: () => Promise<unknown>, after?: () => void) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await task()
      clearCache('chat')
      void revalidator.revalidate()
      after?.()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось выполнить действие.')
    } finally {
      setBusy(false)
    }
  }

  const memberIds = new Set(chat.members.map((member) => member.user_id))
  const search = normalizeSearch(query)
  const addable = (candidates ?? []).filter((user) => !memberIds.has(user.id) && normalizeSearch(`${personName(user)} ${user.username}`).includes(search))

  return (
    <Modal
      open
      onOpenChange={(open) => { if (!open) onClose() }}
      title={view === 'add' ? 'Добавить участников' : view === 'leave' ? 'Выйти из группы?' : 'О группе'}
      size="md"
      footer={(
        <>
        {view === 'info' && (
          <>
            <Button destructive onClick={() => setView('leave')}>Выйти из группы</Button>
            {manager && <Button variant="filled" onClick={() => setView('add')}>Добавить людей</Button>}
          </>
        )}
        {view === 'add' && (
          <>
            <Button onClick={() => { setView('info'); setPicked(new Set()); setError('') }}>Назад</Button>
            <Button
              variant="filled"
              loading={busy}
              disabled={picked.size === 0}
              onClick={() => void run(() => addGroupMembers(chat.id, [...picked]), () => { setView('info'); setPicked(new Set()) })}
            >
              Добавить{picked.size ? ` · ${picked.size}` : ''}
            </Button>
          </>
        )}
        {view === 'leave' && (
          <>
            <Button onClick={() => { setView('info'); setError('') }}>Отмена</Button>
            <Button
              destructive
              variant="filled"
              loading={busy}
              onClick={() => void run(() => removeGroupMember(chat.id, chat.currentUserId ?? ''), () => { onClose(); void navigate('/messenger') })}
            >
              Выйти
            </Button>
          </>
        )}
        </>
      )}
    >
        {view === 'info' && (
          <div className="group-info">
            {manager ? (
              <div className="group-info__rename">
                <Input aria-label="Название группы" maxLength={100} value={title} onValueChange={setTitle} />
                <Button
                  size="md"
                  loading={busy}
                  disabled={!title.trim() || title.trim() === chat.title}
                  onClick={() => void run(() => renameGroup(chat.id, title.trim()))}
                >
                  Сохранить
                </Button>
              </div>
            ) : (
              <h3 className="group-info__title m-0">{chat.title}</h3>
            )}
            <h4 className="group-info__heading m-0">Участники · {chat.members.length}</h4>
            <ul className="group-info__members m-0 list-none p-0" role="list">
              {chat.members.map((member) => (
                <li key={member.user_id} className="group-info__member">
                  <ChatAvatar name={personName(member.user)} src={member.user.avatar_url} online={onlineIds.has(member.user_id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {personName(member.user)}{member.user_id === chat.currentUserId ? ' (вы)' : ''}
                    </span>
                    <span className="group-info__role block truncate">
                      {member.role && roleLabels[member.role] ? roleLabels[member.role] : `@${member.user.username}`}
                      {onlineIds.has(member.user_id) && <span className="group-info__online"> · в сети</span>}
                    </span>
                  </span>
                  {canRemove(member.role, member.user_id) && (
                    <Button
                      size="sm"
                      destructive
                      disabled={busy}
                      aria-label={`Убрать: ${personName(member.user)}`}
                      onClick={() => void run(() => removeGroupMember(chat.id, member.user_id))}
                    >
                      Убрать
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {error && <p className="group-info__error m-0" role="alert">{error}</p>}
          </div>
        )}

        {view === 'add' && (
          <div className="group-info">
            <SearchField aria-label="Поиск людей" placeholder="Имя или @логин" value={query} onValueChange={setQuery} />
            {!candidates && !error && <p className="m-0" role="status">Загружаем…</p>}
            {candidates && addable.length === 0 && <p className="m-0" role="status">Некого добавить.</p>}
            <ul className="group-info__members m-0 list-none p-0" role="list">
              {addable.map((user) => (
                <li key={user.id}>
                  <label className="group-info__member">
                    <Checkbox
                      checked={picked.has(user.id)}
                      onCheckedChange={(on) => setPicked((current) => {
                        const next = new Set(current)
                        if (on) next.add(user.id)
                        else next.delete(user.id)
                        return next
                      })}
                    />
                    <ChatAvatar name={personName(user)} src={user.avatar_url} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{personName(user)}</span>
                      <span className="group-info__role block truncate">@{user.username}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {error && <p className="group-info__error m-0" role="alert">{error}</p>}
          </div>
        )}

        {view === 'leave' && (
          <div className="group-info">
            <p className="m-0">
              {me?.role === 'owner' && chat.members.length > 1
                ? 'Вы владелец: группа перейдёт к другому участнику. Вернуться можно только по приглашению.'
                : 'Вернуться можно будет только по приглашению.'}
            </p>
            {error && <p className="group-info__error m-0" role="alert">{error}</p>}
          </div>
        )}
    </Modal>
  )
}
