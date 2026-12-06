import { isRouteErrorResponse, Link, useLoaderData, useRevalidator, useRouteError } from 'react-router'
import { LiveCommunity } from './LiveCommunity'
import type { loadCommunity } from './community-data'
import './community-page.css'

export function CommunityPage() {
  const data = useLoaderData<typeof loadCommunity>()
  return <LiveCommunity key={data.feed.viewer.id + ':' + data.community.slug} initial={data.community} feed={data.feed} />
}

export function CommunityErrorPage() {
  const error = useRouteError()
  const retry = useRevalidator()
  const missing = isRouteErrorResponse(error) && error.status === 404
  return (
    <section className="profile">
      <div className="profile__card profile__contacts">
        <h1 className="m-0">{missing ? 'Сообщество не найдено' : 'Сообщество недоступно'}</h1>
        <div className="mt-4 flex flex-wrap gap-3">
          {!missing && <button className="profile__button" type="button" disabled={retry.state !== 'idle'} onClick={() => void retry.revalidate()}>Повторить</button>}
          <Link className="profile__button" to="/">На главную</Link>
        </div>
      </div>
    </section>
  )
}
