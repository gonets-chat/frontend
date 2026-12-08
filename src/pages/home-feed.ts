import type { LoaderFunctionArgs } from 'react-router'
import { clearCache } from '../app/loader-cache'
import { apiRequest, MessengerApiError, personName, withSession } from './messenger-api'
import { getFriends } from './friends-api'
import type { Person } from './messenger-api'
import { getCommunityList } from './community-list'

export type FeedPost = {
  id: string
  text: string
  createdAt: string
  author: string
  avatar?: string | null
  community?: string
  communityName?: string
  image?: string
  imageAlt?: string
  /** The pictures of a post from the server, in order. */
  images?: string[]
  likes?: number
  demo?: boolean
  server?: boolean
  liked?: boolean
  saved?: boolean
  commentsCount?: number
  /** The viewer may delete it: their own post or one in a community they own. */
  canDelete?: boolean
}

export type ServerReaction = { likes_count: number; liked: boolean }
export type ServerPost = ServerReaction & {
  id: string; content: string; author: Person; created_at: string; comments_count: number; saved: boolean
  community?: { slug: string; name: string; avatar_url: string | null } | null
  /** Links to the post's pictures, in order. */
  images?: string[]
  can_delete?: boolean
}
export type ServerFeed = { viewer: Person; items: ServerPost[]; next_before: string | null }

export function loadHome(args: LoaderFunctionArgs) {
  return withSession(args.request, async () => {
    const [{ friends }, feed, live] = await Promise.all([
      getFriends(args.request.signal),
      getFeedPage(args.request.signal),
      getCommunityList(args.request.signal).catch(() => []),
    ])
    const migration = await importLegacyBookmarks(feed.viewer.id, args.request.signal)
    for (const post of feed.items) {
      post.saved = migration.bookmarks.get(post.id) ?? post.saved
    }
    return { friends, feed, communities: live, migrationFailed: migration.failed }
  })
}

export function getFeedPage(signal?: AbortSignal, before?: string, saved = false) {
  const suffix = before ? '?' + new URLSearchParams({ before }) : ''
  return apiRequest<ServerFeed>((saved ? '/feed/saved' : '/feed') + suffix, { signal })
}

/** A person's own posts, as their profile page shows them. */
export function getUserPosts(userId: string, signal?: AbortSignal, before?: string) {
  const suffix = before ? '?' + new URLSearchParams({ before }) : ''
  return apiRequest<ServerFeed>('/feed/users/' + encodeURIComponent(userId) + suffix, { signal })
}

/** A post of text, pictures or both; pictures go as a form, as the server takes files. */
export function publishPost(content: string, photos: Blob[] = []) {
  if (!photos.length) {
    return apiRequest<ServerPost>('/posts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }),
    })
  }
  return apiRequest<ServerPost>('/posts/photos', { method: 'POST', body: photoForm(content, photos) })
}

export function photoForm(content: string, photos: Blob[]) {
  const body = new FormData()
  body.set('content', content)
  photos.forEach((photo, index) => body.append('files', photo, `photo-${index + 1}.jpg`))
  return body
}

export function setPostLike(id: string, liked: boolean) {
  return apiRequest<ServerReaction>('/posts/' + encodeURIComponent(id) + '/like', { method: liked ? 'PUT' : 'DELETE' })
}

export function feedPost(post: ServerPost): FeedPost {
  return {
    id: post.id, text: post.content, author: post.community?.name ?? personName(post.author),
    avatar: post.community ? post.community.avatar_url : post.author.avatar_url,
    community: post.community?.slug, communityName: post.community?.name,
    createdAt: post.created_at, likes: post.likes_count, liked: post.liked, server: true,
    saved: post.saved, commentsCount: post.comments_count, images: post.images ?? [],
    canDelete: post.can_delete,
  }
}

export type FeedComment = { id: string; author: string; text: string }
export type PostActivity = { liked?: boolean; saved?: boolean; comments?: FeedComment[] }
export type FeedState = { posts: FeedPost[]; activity: Record<string, PostActivity>; subscriptions?: string[] }

export const demoPosts: FeedPost[] = [
  { id: 'demo-river', author: 'Анна Смирнова', text: 'В субботу встречаемся у набережной 🌿 Кто с нами?', createdAt: '2026-11-27T12:14:00+01:00', image: '/home-riverside.jpg', imageAlt: 'Набережная на закате', likes: 24, demo: true },
]

export function readFeed(storageKey?: string): FeedState {
  const empty = { posts: [], activity: {} }
  if (!storageKey) return empty
  try {
    const saved: Partial<FeedState> | null = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    return saved && Array.isArray(saved.posts) && saved.activity && typeof saved.activity === 'object'
      ? { posts: saved.posts, activity: saved.activity, subscriptions: Array.isArray(saved.subscriptions) ? saved.subscriptions : undefined }
      : empty
  } catch {
    return empty
  }
}


export type ServerComment = { id: string; content: string; author: Person }
type CommentCount = { comments_count: number }
type CommentPage = CommentCount & { items: ServerComment[]; next_before: string | null }

function postPath(id: string) {
  return '/posts/' + encodeURIComponent(id)
}

export function setPostBookmark(id: string, saved: boolean, signal?: AbortSignal, legacyOwner?: string) {
  const suffix = legacyOwner ? '?' + new URLSearchParams({ legacy_owner: legacyOwner }) : ''
  return apiRequest<{ saved: boolean }>(postPath(id) + '/bookmark' + suffix, {
    method: saved ? 'PUT' : 'DELETE', signal,
  })
}

export async function deletePost(id: string) {
  await apiRequest<void>(postPath(id), { method: 'DELETE' })
  // A community's page is kept in the loader cache; its post count changes too.
  clearCache('communit')
}

export function getComments(id: string, signal?: AbortSignal, before?: string) {
  const suffix = before ? '?' + new URLSearchParams({ before }) : ''
  return apiRequest<CommentPage>(postPath(id) + '/comments' + suffix, { signal })
}

export function publishComment(id: string, content: string, clientId: string) {
  return apiRequest<CommentCount & { item: ServerComment }>(postPath(id) + '/comments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, client_id: clientId }),
  })
}

export function removeComment(id: string, commentId: string) {
  return apiRequest<CommentCount>(postPath(id) + '/comments/' + encodeURIComponent(commentId), { method: 'DELETE' })
}

export function updateFeedStorage(key: string, fallback: FeedState, update: (state: FeedState) => FeedState) {
  let next = update(fallback)
  try {
    if (localStorage.getItem(key) !== null) next = update(readFeed(key))
    localStorage.setItem(key, JSON.stringify(next))
    return { state: next, persisted: true }
  } catch {
    return { state: next, persisted: false }
  }
}

async function importLegacyBookmarks(viewerId: string, signal: AbortSignal) {
  const key = 'gonets-feed-v1:' + viewerId
  const state = readFeed(key)
  const localIds = new Set(state.posts.map(({ id }) => id))
  const pending = Object.entries(state.activity).filter(([id, activity]) =>
    activity?.saved && !localIds.has(id) && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id),
  )
  const bookmarks = new Map<string, boolean>()
  let failed = false
  for (let index = 0; index < pending.length; index += 5) {
    await Promise.all(pending.slice(index, index + 5).map(async ([id]) => {
      try {
        const { saved } = await setPostBookmark(id, true, signal, viewerId)
        bookmarks.set(id, saved)
      } catch (error) {
        if (signal.aborted) throw error
        if (!(error instanceof MessengerApiError && error.status === 404)) failed = true
      }
    }))
  }
  if (bookmarks.size) {
    const { persisted } = updateFeedStorage(key, state, (current) => {
      const activity = { ...current.activity }
      for (const id of bookmarks.keys()) {
        if (activity[id]) activity[id] = { ...activity[id], saved: false }
      }
      return { ...current, activity }
    })
    failed ||= !persisted
  }
  return { bookmarks, failed }
}
