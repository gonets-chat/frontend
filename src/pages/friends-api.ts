import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router'
import { cached, clearCache } from '../app/loader-cache'
import { apiRequest, MessengerApiError, withSession } from './messenger-api'
import type { Person } from './messenger-api'

export type Friendship = {
  status: 'none' | 'incoming' | 'outgoing' | 'friend' | 'unavailable'
  relation_id: string | null
}

export type FriendPerson = Person & { friendship: Friendship; is_online: boolean }
type Friends = { friends: FriendPerson[]; incoming: FriendPerson[]; outgoing: FriendPerson[] }
type PeoplePage = { items: FriendPerson[]; next_after: string | null }

export function getFriends(signal: AbortSignal) {
  return apiRequest<Friends>('/users/friends', { signal })
}

export function loadFriends({ request }: LoaderFunctionArgs) {
  return withSession(request, () => cached('friends', request.signal, getFriends))
}

export function searchPeople(
  q: string, withPhoto: boolean, sortBy: 'name' | 'surname', signal: AbortSignal, after?: string,
) {
  const params = new URLSearchParams({ q, with_photo: String(withPhoto), sort_by: sortBy })
  if (after) params.set('after', after)
  return apiRequest<PeoplePage>('/users/search?' + params, { signal })
}

function friendshipPath(userId: string) {
  return '/users/' + encodeURIComponent(userId) + '/friendship'
}

export function getFriendship(userId: string, signal: AbortSignal) {
  return apiRequest<Friendship>(friendshipPath(userId), { signal })
}

export async function changeFriendship({ request }: ActionFunctionArgs) {
  return withSession(request, async () => {
    const form = await request.formData()
    const userId = form.get('userId')
    if (typeof userId !== 'string' || !userId) return { error: 'Пользователь не выбран.' }
    // Lists of friends and profiles change with the answer; the router reads them again after this.
    clearCache('friends')
    clearCache('profile')
    try {
      const friendship = await apiRequest<Friendship>(friendshipPath(userId), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: request.signal,
        body: JSON.stringify({ action: form.get('action'), relation_id: form.get('relationId') || null }),
      })
      return { friendship, userId }
    } catch (error) {
      if (error instanceof MessengerApiError) {
        if (error.status === 401) throw error
        if (error.status === 409) {
          return { error: 'Состояние заявки изменилось.', friendship: await getFriendship(userId, request.signal), userId }
        }
      }
      return { error: 'Не удалось изменить заявку. Попробуйте ещё раз.' }
    }
  })
}
