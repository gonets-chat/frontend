import { redirect } from 'react-router'
import type { LoaderFunctionArgs } from 'react-router'
import { apiRequest, MessengerApiError, withSession } from './messenger-api'
import { getFriends, getFriendship } from './friends-api'
import { getCommunityList } from './community-list'
import { cached } from '../app/loader-cache'
import type { Person } from './messenger-api'

const profileId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

export function getCurrentProfile(signal: AbortSignal) {
  return apiRequest<Person>('/users/me', { signal })
}

export function loadProfile({ params: { userId }, request }: LoaderFunctionArgs) {
  return withSession(request, async () => {
    if (!userId) {
      return cached('profile:me', request.signal, async (signal) => {
        const [person, contacts, communities] = await Promise.all([
          getCurrentProfile(signal),
          getFriends(signal).then(({ friends }) => friends).catch(() => []),
          getCommunityList(signal).then((list) => list.filter(({ subscribed }) => subscribed)).catch(() => []),
        ])
        return { own: true as const, person, contacts, communities }
      })
    }
    if (!profileId.test(userId)) throw new Response(null, { status: 404 })
    try {
      const profile = await cached(`profile:${userId}`, request.signal, async (signal) => {
        const [viewer, person, friendship] = await Promise.all([
          getCurrentProfile(signal),
          apiRequest<Person>('/users/' + encodeURIComponent(userId), { signal }),
          getFriendship(userId, signal),
        ])
        return { own: false as const, person, friendship, self: viewer.id === person.id }
      })
      if (profile.self) throw redirect('/profile')
      return profile
    } catch (error) {
      if (error instanceof MessengerApiError && error.status === 404) throw new Response(null, { status: 404 })
      throw error
    }
  })
}

export async function changeAvatar(file: File) {
  const body = new FormData()
  body.set('file', file)
  try {
    return await apiRequest<Person>('/users/me/avatar', { method: 'POST', body })
  } catch (error) {
    if (error instanceof MessengerApiError) {
      if (error.status === 413) throw new Error('Фото больше 3 МБ.')
      if (error.status === 415) throw new Error('Выберите файл JPEG, PNG или WebP.')
    }
    throw new Error('Не удалось сменить фото. Попробуйте ещё раз.')
  }
}

export async function removeAvatar() {
  try {
    return await apiRequest<Person>('/users/me/avatar', { method: 'DELETE' })
  } catch {
    throw new Error('Не удалось убрать фото. Попробуйте ещё раз.')
  }
}

export type ProfileChanges = Partial<Pick<Person, 'first_name' | 'second_name' | 'username' | 'bio'>>

function profileFailure(error: unknown, fallback: string) {
  if (error instanceof MessengerApiError) {
    if (error.status === 403) return new Error('Неверный текущий пароль.')
    if (error.status === 409) return new Error('Это имя пользователя или почта уже заняты.')
    if (error.status === 422) return new Error('Проверьте поля: имя и логин не короче нужного, пароль от 8 символов.')
    if (error.status === 429) return new Error('Слишком много попыток. Попробуйте через минуту.')
  }
  return new Error(fallback)
}

const jsonHeaders = { 'Content-Type': 'application/json' }

export async function updateProfile(changes: ProfileChanges) {
  try {
    return await apiRequest<Person>('/users/me', { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify(changes) })
  } catch (error) {
    throw profileFailure(error, 'Не удалось сохранить профиль. Попробуйте ещё раз.')
  }
}

export function getAccount(signal?: AbortSignal) {
  return apiRequest<{ email: string }>('/users/me/account', { signal })
}

export async function changeEmail(newEmail: string, currentPassword: string) {
  try {
    return await apiRequest<{ email: string }>('/users/me/email', {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({ new_email: newEmail, current_password: currentPassword }),
    })
  } catch (error) {
    throw profileFailure(error, 'Не удалось сменить почту. Попробуйте ещё раз.')
  }
}

export async function changePassword(currentPassword: string, newPassword: string) {
  try {
    await apiRequest<void>('/users/me/password', {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    })
  } catch (error) {
    throw profileFailure(error, 'Не удалось сменить пароль. Попробуйте ещё раз.')
  }
}
