import { useFetcher } from 'react-router'
import type { changeFriendship, Friendship } from './friends-api'

const actions = {
  none: [{ value: 'request', label: 'Добавить в друзья' }],
  incoming: [{ value: 'accept', label: 'Принять' }, { value: 'reject', label: 'Отклонить' }],
  outgoing: [{ value: 'cancel', label: 'Отменить заявку' }],
  friend: [{ value: 'remove', label: 'Удалить из друзей' }],
  unavailable: [],
}

export function FriendActions({ userId, friendship, inProfile = false, search = false }: {
  userId: string; friendship: Friendship; inProfile?: boolean; search?: boolean
}) {
  const fetcher = useFetcher<typeof changeFriendship>()
  const status = search && fetcher.data?.userId === userId ? fetcher.data.friendship ?? friendship : friendship
  return (
    <fetcher.Form className="flex min-w-0 flex-wrap items-center gap-2" method="post" action="/friends">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="relationId" value={status.relation_id ?? ''} />
      {actions[status.status].map(({ value, label }) => (
        <button key={value} className={inProfile ? 'profile__button' : 'friends__find'} type="submit" name="action" value={value} disabled={fetcher.state !== 'idle'}>{label}</button>
      ))}
      {fetcher.data?.error && <span className="friends__error" role="alert">{fetcher.data.error}</span>}
    </fetcher.Form>
  )
}
