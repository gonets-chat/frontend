import { useState } from 'react'
import { Link, useLoaderData } from 'react-router'
import { Glass } from 'glisse'
import { ListSearch } from './ChatListPage'
import { CommunityAvatar } from './CommunityAvatar'
import { communityIcon } from './community-list'
import type { loadCommunities } from './community-list'
import { normalizeSearch } from './messenger-api'
import './communities-page.css'

function members(count: number) {
  const last = count % 10
  const word = count % 100 > 10 && count % 100 < 15 ? 'подписчиков' : last === 1 ? 'подписчик' : last >= 2 && last <= 4 ? 'подписчика' : 'подписчиков'
  return `${count} ${word}`
}

/** Every community on one page: a card for each, leading to its own page. */
export function CommunitiesPage() {
  const { communities } = useLoaderData<typeof loadCommunities>()
  const [query, setQuery] = useState('')
  const search = normalizeSearch(query.trim())
  const shown = search
    ? communities.filter(({ name }) => normalizeSearch(name).includes(search))
    : communities

  return (
    <section className="communities" aria-labelledby="communities-title">
      <Glass variant="regular" className="communities__head">
        <h1 id="communities-title" className="m-0">Сообщества</h1>
        <ListSearch label="Поиск сообществ" placeholder="Название сообщества" value={query} onChange={(value) => setQuery(value.slice(0, 100))} />
      </Glass>
      {!shown.length && <p className="communities__empty m-0" role="status">Совпадений нет.</p>}
      <ul className="communities__grid m-0 list-none p-0" role="list">
        {shown.map(({ slug, name, members_count, avatar_url }) => (
          <li key={slug}>
            <Glass variant="regular" className="communities__card">
              <Link className="communities__link" to={`/communities/${slug}`}>
                <CommunityAvatar id={slug} icon={communityIcon(slug)} src={avatar_url} className="communities__avatar" />
                <span className="min-w-0">
                  <span className="communities__name">{name}</span>
                  <span className="communities__muted communities__line">{members(members_count)}</span>
                </span>
              </Link>
            </Glass>
          </li>
        ))}
      </ul>
    </section>
  )
}
