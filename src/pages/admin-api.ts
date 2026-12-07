import { data } from 'react-router'
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router'
import { apiRequest, MessengerApiError, withSession } from './messenger-api'

export type AdminTab = 'stats' | 'users' | 'posts' | 'comments' | 'communities'
export const adminTabs: { value: AdminTab; label: string }[] = [
  { value: 'stats', label: 'Статистика' },
  { value: 'users', label: 'Люди' },
  { value: 'posts', label: 'Посты' },
  { value: 'comments', label: 'Комментарии' },
  { value: 'communities', label: 'Сообщества' },
]
export const adminPageSize = 30

export type AdminStats = {
  users_total: number
  users_new_day: number
  users_new_week: number
  users_banned: number
  users_online: number
  posts_total: number
  posts_new_day: number
  comments_total: number
  messages_total: number
  messages_new_day: number
  communities_total: number
}

export type AdminAuthor = { id: string; username: string; first_name: string; second_name: string }

export type AdminUser = AdminAuthor & {
  email: string
  avatar_url: string | null
  created_at: string
  last_seen_at: string | null
  email_verified_at: string | null
  is_admin: boolean
  banned_at: string | null
  /** A test account: the act-as key may act as it. */
  is_test: boolean
}

/** One act-as token given out: as whom, from where, until when. */
export type ActAsGrant = {
  id: string
  user_id: string
  username: string
  ip_address: string | null
  created_at: string
  expires_at: string
}

export type AdminPost = {
  id: string
  title: string | null
  content: string
  author: AdminAuthor
  community: { slug: string; name: string } | null
  created_at: string
  likes_count: number
  comments_count: number
  is_deleted: boolean
}

export type AdminComment = {
  id: string
  post_id: string
  content: string
  author: AdminAuthor
  created_at: string
  is_deleted: boolean
}

export type AdminCommunity = {
  id: string
  slug: string
  name: string
  category: string | null
  owner: AdminAuthor
  members_count: number
  posts_count: number
  is_verified: boolean
  is_private: boolean
  is_deleted: boolean
  created_at: string
}

type Page<T> = { items: T[]; total: number }

export type AdminData =
  | { tab: 'stats'; stats: AdminStats; grants: ActAsGrant[] }
  | { tab: 'users'; page: Page<AdminUser> }
  | { tab: 'posts'; page: Page<AdminPost> }
  | { tab: 'comments'; page: Page<AdminComment> }
  | { tab: 'communities'; page: Page<AdminCommunity> }

/** Whether the signed-in person may open the admin panel: the server answers 204 or 403. */
export async function isAdmin(signal: AbortSignal) {
  try {
    await apiRequest<void>('/admin/me', { signal })
    return true
  } catch (error) {
    if (error instanceof MessengerApiError && error.status === 403) return false
    throw error
  }
}

function adminTab(value: string | null): AdminTab {
  return adminTabs.some((tab) => tab.value === value) ? value as AdminTab : 'stats'
}

export function loadAdmin({ request }: LoaderFunctionArgs): Promise<AdminData> {
  return withSession(request, async () => {
    const url = new URL(request.url)
    const tab = adminTab(url.searchParams.get('tab'))
    const { signal } = request
    try {
      if (tab === 'stats') {
        const [stats, grants] = await Promise.all([
          apiRequest<AdminStats>('/admin/stats', { signal }),
          apiRequest<ActAsGrant[]>('/admin/act-as-grants', { signal }),
        ])
        return { tab, stats, grants }
      }
      const params = new URLSearchParams({
        offset: String(Math.max(0, Number(url.searchParams.get('offset')) || 0)),
        limit: String(adminPageSize),
      })
      const q = url.searchParams.get('q')?.trim()
      if (q) params.set('q', q)
      const deleted = url.searchParams.get('deleted')
      if ((tab === 'posts' || tab === 'comments') && (deleted === 'true' || deleted === 'false')) params.set('deleted', deleted)
      const page = await apiRequest<Page<never>>(`/admin/${tab}?${params}`, { signal })
      return { tab, page } as AdminData
    } catch (error) {
      if (error instanceof MessengerApiError && error.status === 403) {
        throw data('Раздел доступен только администраторам.', { status: 403 })
      }
      throw error
    }
  })
}

const changeTargets: Record<string, string> = {
  user: '/admin/users/',
  post: '/admin/posts/',
  comment: '/admin/comments/',
  community: '/admin/communities/',
}

/** One moderation change from a row's button: what, which one, and the field to set. */
export async function changeAdmin({ request }: ActionFunctionArgs) {
  return withSession(request, async () => {
    const form = await request.formData()
    const base = changeTargets[String(form.get('kind'))]
    const id = form.get('id')
    const field = form.get('field')
    if (!base || typeof id !== 'string' || typeof field !== 'string') return { error: 'Неизвестное действие.' }
    try {
      await apiRequest<unknown>(base + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: form.get('value') === 'true' }),
        signal: request.signal,
      })
      return { error: '' }
    } catch (error) {
      if (error instanceof MessengerApiError && error.status === 401) throw error
      if (error instanceof MessengerApiError && error.status === 400) {
        return { error: 'Нельзя заблокировать себя или лишить себя прав администратора.' }
      }
      return { error: 'Не удалось сохранить. Попробуйте ещё раз.' }
    }
  })
}
