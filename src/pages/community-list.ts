import type { LoaderFunctionArgs } from 'react-router'
import type { FeedIconKind } from '../components/ui/feed-icon'
import { apiRequest, withSession } from './messenger-api'

export const communities = [
  { id: 'photo', name: 'Фотопрогулки', icon: 'camera' },
  { id: 'books', name: 'Книжный клуб', icon: 'book' },
  { id: 'gonets', name: 'Гонец', icon: 'send' },
] as const

export type Community = (typeof communities)[number]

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

/** The list the sidebar and the communities page show: the demo ones first, then those the server has. */
export function mergeCommunities(live: CommunityListItem[]): CommunityListItem[] {
  const demo = communities
    .filter(({ id }) => id !== 'gonets' && !live.some(({ slug }) => slug === id))
    .map(({ id, name }): CommunityListItem => ({
      slug: id, name, avatar_url: null, description: null, category: null, members_count: 0, subscribed: false, can_publish: false,
    }))
  return [...demo, ...live]
}

export function loadCommunities({ request }: LoaderFunctionArgs) {
  return withSession(request, async () => {
    const live = await getCommunityList(request.signal).catch(() => [])
    return { communities: mergeCommunities(live) }
  })
}
