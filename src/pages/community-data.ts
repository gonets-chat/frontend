import type { LoaderFunctionArgs } from 'react-router'
import { photoForm } from './home-feed'
import type { ServerFeed, ServerPost } from './home-feed'
import { apiRequest, MessengerApiError, withSession } from './messenger-api'
import type { Person } from './messenger-api'
import { cached, clearCache } from '../app/loader-cache'

export type CommunityProfile = {
  slug: string; name: string; avatar_url: string | null; description: string | null
  category: string | null; members_count: number; subscribed: boolean; can_publish: boolean
}

function communityPath(slug: string) {
  return '/feed/communities/' + encodeURIComponent(slug)
}

export function getCommunityPage(slug: string, signal?: AbortSignal, before?: string) {
  const suffix = before ? '?' + new URLSearchParams({ before }) : ''
  return apiRequest<{ community: CommunityProfile; feed: ServerFeed }>(communityPath(slug) + suffix, { signal })
}

export type CommunityChanges = Partial<Pick<CommunityProfile, 'name' | 'description' | 'category'>>

/** The owner's edits: what is sent changes, an empty description or category clears it. */
export async function updateCommunity(slug: string, changes: CommunityChanges) {
  clearCache('communit')
  clearCache('profile:me')
  try {
    return await apiRequest<CommunityProfile>(communityPath(slug), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
    })
  } catch (error) {
    if (error instanceof MessengerApiError && error.status === 422) throw new Error('Проверьте название: от 1 до 120 символов.')
    throw new Error('Не удалось сохранить. Попробуйте ещё раз.')
  }
}

export async function changeCommunityAvatar(slug: string, file: File) {
  clearCache('communit')
  clearCache('profile:me')
  const body = new FormData()
  body.set('file', file)
  try {
    return await apiRequest<CommunityProfile>(communityPath(slug) + '/avatar', { method: 'POST', body })
  } catch (error) {
    if (error instanceof MessengerApiError && error.status === 413) throw new Error('Картинка больше 3 МБ.')
    if (error instanceof MessengerApiError && error.status === 415) throw new Error('Выберите JPEG, PNG или WebP.')
    throw new Error('Не удалось загрузить картинку.')
  }
}

export async function removeCommunityAvatar(slug: string) {
  clearCache('communit')
  clearCache('profile:me')
  try {
    return await apiRequest<CommunityProfile>(communityPath(slug) + '/avatar', { method: 'DELETE' })
  } catch {
    throw new Error('Не удалось убрать картинку.')
  }
}

export function setCommunitySubscription(slug: string, subscribed: boolean) {
  // Counts and the viewer's own list of communities change with it.
  clearCache('communit')
  clearCache('profile:me')
  return apiRequest<CommunityProfile>(communityPath(slug) + '/subscription', { method: subscribed ? 'PUT' : 'DELETE' })
}

export function publishCommunityPost(slug: string, content: string, photos: Blob[] = []) {
  if (photos.length) {
    return apiRequest<ServerPost>(communityPath(slug) + '/posts/photos', { method: 'POST', body: photoForm(content, photos) })
  }
  return apiRequest<ServerPost>(communityPath(slug) + '/posts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }),
  })
}

/** The latest subscribers, and which of them are the viewer's friends. */
export type CommunityMembers = { members: Person[]; total: number; friends: Person[]; friends_total: number }

export function getCommunityMembers(slug: string, signal?: AbortSignal) {
  return apiRequest<CommunityMembers>(communityPath(slug) + '/members?limit=12', { signal })
}

export function loadCommunity({ params, request }: LoaderFunctionArgs) {
  return withSession(request, async () => {
    const slug = params.communityId
    if (!slug) throw new Response(null, { status: 404 })
    try {
      return await cached(`community:${slug}`, request.signal, (signal) => getCommunityPage(slug, signal))
    } catch (error) {
      if (error instanceof MessengerApiError && error.status === 404) throw new Response(null, { status: 404 })
      throw error
    }
  })
}
