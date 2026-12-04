import type { LoaderFunctionArgs } from 'react-router'
import { communities, demoPosts } from './home-feed'
import type { ServerFeed, ServerPost } from './home-feed'
import { apiRequest, MessengerApiError, withSession } from './messenger-api'
import { getCurrentProfile } from './profile-api'

const riverside = { image: '/home-riverside.jpg', imageAlt: 'Набережная на закате' }

const details = {
  photo: {
    category: 'Городские прогулки и фотография',
    subscribers: ['Анна Смирнова', 'Иван Орлов', 'Мария Волкова', 'Алексей Миронов', 'Юлия Котова', 'Дарья Власова'],
    friends: ['Анна Смирнова', 'Иван Орлов'],
    contact: { name: 'Анна Смирнова', role: 'Организатор прогулок' },
    article: { title: 'Как подготовиться к фотопрогулке', text: 'Проверьте заряд камеры или телефона и освободите место для снимков. Возьмите воду и удобную обувь. На маршруте попробуйте снять одну сцену с двух точек, а после прогулки сравните кадры.' },
    photo: riverside,
  },
  books: {
    category: 'Книги и встречи',
    subscribers: ['София Морозова', 'Нина Лебедева', 'Валерия Соколова', 'Дмитрий Волков'],
    friends: ['София Морозова'],
    contact: { name: 'Нина Лебедева', role: 'Ведущая встреч' },
    article: { title: 'Как проходит встреча клуба', text: 'В начале делимся общими впечатлениями, затем обсуждаем отрывки и вопросы читателей. В конце предлагаем книги для следующей встречи и выбираем одну голосованием.' },
  },
  gonets: {
    category: 'Новости проекта',
    subscribers: ['Михаил Петров', 'Екатерина Белова', 'Павел Федоров', 'Максим Орлов'],
    friends: [],
    contact: { name: 'Михаил Петров', role: 'Куратор сообщества' },
    article: { title: 'Как пользоваться лентой', text: 'На главной можно опубликовать заметку, поставить лайк и открыть сообщества. Чтобы вернуться к понравившейся записи, добавьте её в сохранённое.' },
  },
} satisfies Record<(typeof communities)[number]['id'], {
  category: string
  subscribers: string[]
  friends: string[]
  contact: { name: string; role: string }
  article: { title: string; text: string }
  photo?: typeof riverside
}>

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

export function setCommunitySubscription(slug: string, subscribed: boolean) {
  return apiRequest<CommunityProfile>(communityPath(slug) + '/subscription', { method: subscribed ? 'PUT' : 'DELETE' })
}

export function publishCommunityPost(slug: string, content: string) {
  return apiRequest<ServerPost>(communityPath(slug) + '/posts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }),
  })
}

export function loadCommunity({ params, request }: LoaderFunctionArgs) {
  return withSession(request, async () => {
    const slug = params.communityId
    if (!slug) throw new Response(null, { status: 404 })
    const demo = communities.find(({ id }) => id === slug)
    if (!demo || slug === 'gonets') {
      try {
        return { live: true as const, ...await getCommunityPage(slug, request.signal) }
      } catch (error) {
        if (!(error instanceof MessengerApiError && error.status === 404)) throw error
        if (!demo) throw new Response(null, { status: 404 })
      }
    }
    if (!demo) throw new Response(null, { status: 404 })
    const info = details[demo.id]
    const photo = 'photo' in info ? info.photo : undefined
    const posts = demoPosts.filter(({ community: id }) => id === demo.id).map((post) => ({ ...post, ...photo }))
    const viewer = await getCurrentProfile(request.signal)
    return { live: false as const, community: demo, info, photo, posts, viewer }
  })
}
