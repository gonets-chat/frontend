import { UserCheck } from 'lucide-react'
import { useFetcher } from 'react-router'
import { Menu } from 'glisse'
import type { changeFriendship, Friendship } from './friends-api'

const actions = {
  none: [{ value: 'request', label: 'Добавить в друзья' }],
  incoming: [{ value: 'accept', label: 'Принять' }, { value: 'reject', label: 'Отклонить' }],
  outgoing: [{ value: 'cancel', label: 'Отменить заявку' }],
  friend: [{ value: 'remove', label: 'Удалить из друзей' }],
  unavailable: [],
}

/** On a phone a friend's "Удалить из друзей" hides in a small menu, so the row's or page's main button
    is "Написать", not the one that ends the friendship. On a computer it stays a button, as before. */
export function FriendActions({ userId, friendship, inProfile = false, search = false }: {
  userId: string; friendship: Friendship; inProfile?: boolean; search?: boolean
}) {
  const fetcher = useFetcher<typeof changeFriendship>()
  const status = search && fetcher.data?.userId === userId ? fetcher.data.friendship ?? friendship : friendship
  const busy = fetcher.state !== 'idle'
  return (
    <fetcher.Form className="friend-actions flex min-w-0 flex-wrap items-center gap-2" method="post" action="/friends">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="relationId" value={status.relation_id ?? ''} />
      {actions[status.status].map(({ value, label }) => (
        <button
          key={value}
          className={`${inProfile ? 'profile__button' : 'friends__find'}${status.status === 'friend' ? ' friend-actions__wide' : ''}`}
          type="submit"
          name="action"
          value={value}
          disabled={busy}
        >
          {label}
        </button>
      ))}
      {status.status === 'friend' && (
        <Menu
          className="friend-actions__menu"
          aria-label="В друзьях"
          icon={<UserCheck size={18} aria-hidden="true" />}
          align={inProfile ? "start" : "end"}
          items={[{
            label: 'Удалить из друзей',
            destructive: true,
            disabled: busy,
            onSelect: () => void fetcher.submit(
              { userId, relationId: status.relation_id ?? '', action: 'remove' },
              { method: 'post', action: '/friends' },
            ),
          }]}
        />
      )}
      {fetcher.data?.error && <span className="friends__error" role="alert">{fetcher.data.error}</span>}
    </fetcher.Form>
  )
}
