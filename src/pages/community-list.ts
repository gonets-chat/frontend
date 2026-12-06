import type { LoaderFunctionArgs } from 'react-router'
import type { FeedIconKind } from '../components/ui/feed-icon'
import { apiRequest, withSession } from './messenger-api'
import { cached } from '../app/loader-cache'

export type CommunityListItem = {
  slug: string
  name: string
  avatar_url: string | null
  description: string | null
  category: string | null
  members_count: number
  subscribed: boolean
  can_publish: boolean
}

// Which glyph stands for a community whose picture is not set.
const icons: Record<string, FeedIconKind> = {
  photo: 'camera',
  books: 'book',
  gonets: 'send',
  memes: 'smile',
  pets: 'paw',
  cinema: 'film',
  games: 'gamepad',
  music: 'music',
  travel: 'plane',
  food: 'food',
}

export function communityIcon(slug: string): FeedIconKind {
  return icons[slug] ?? 'send'
}

export function getCommunityList(signal?: AbortSignal) {
  return apiRequest<CommunityListItem[]>('/feed/communities', { signal })
}

export function loadCommunities({ request }: LoaderFunctionArgs) {
  return withSession(request, async () => {
    const communities = await cached('communities', request.signal, getCommunityList).catch(() => [])
    return { communities }
  })
}
