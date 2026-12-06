import { isRouteErrorResponse, Link, useFetcher, useLoaderData, useRevalidator, useRouteError } from 'react-router'
import { Boxes, MessageCircle, Pencil, Search, UsersRound } from 'lucide-react'
import { Glass } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { ProfileCard, ProfileTile } from '../components/ui/profile-card'
import { CommunityAvatar } from './CommunityAvatar'
import { communityIcon } from './community-list'
import { FriendActions } from './FriendActions'
import { presenceLabel } from './last-seen'
import { personName } from './messenger-api'
import { ProfileWall } from './ProfileWall'
import './profile-page.css'
import type { loadProfile } from './profile-api'

function plural(count: number, one: string, few: string, many: string) {
  const last = count % 10
  const word = count % 100 > 10 && count % 100 < 15 ? many : last === 1 ? one : last >= 2 && last <= 4 ? few : many
  return `${count} ${word}`
}

export function ProfilePage() {
  const profile = useLoaderData<typeof loadProfile>()
  const composer = useFetcher<{ error: string }>()
  const { person } = profile

  return (
    <section className="profile" aria-labelledby="profile-name">
      <Glass variant="regular" className="profile__glass profile__main">
        <ProfileCard
          person={person}
          level={1}
          headingId="profile-name"
          status={profile.own ? undefined : presenceLabel(false, person.last_seen_at)}
          emptyBio={profile.own && <Link className="profile__add-bio" to="/settings/profile">Добавить описание</Link>}
          actions={profile.own ? (
            <>
              <ProfileTile icon={<UsersRound size={22} />} label={plural(profile.contacts.length, 'друг', 'друга', 'друзей')} to="/friends" />
              <ProfileTile icon={<Boxes size={22} />} label={plural(profile.communities.length, 'сообщество', 'сообщества', 'сообществ')} to="/communities" />
              <ProfileTile icon={<Pencil size={22} />} label="Изменить" to="/settings/profile" />
            </>
          ) : (
            <ProfileTile
              icon={<MessageCircle size={22} />}
              label="Написать"
              disabled={composer.state !== 'idle'}
              onClick={() => void composer.submit({ userId: person.id }, { method: 'post', action: '/messenger/new' })}
            />
          )}
        />
        {!profile.own && <div className="profile__friendship"><FriendActions userId={person.id} friendship={profile.friendship} inProfile /></div>}
        {composer.data?.error && <p className="profile__notice m-0" role="alert">{composer.data.error}</p>}
      </Glass>

      {profile.own && (
        <Glass variant="regular" role="region" className="profile__contacts" aria-labelledby="profile-communities">
          <div className="profile__contacts-heading">
            <h2 className="m-0" id="profile-communities">Мои сообщества {profile.communities.length > 0 && <span>{profile.communities.length}</span>}</h2>
            <Link className="profile__more" to="/communities">Все сообщества</Link>
          </div>
          {profile.communities.length === 0 ? (
            <p className="profile__hint m-0">Вы пока ни на что не подписаны.</p>
          ) : (
            <ul className="profile__people m-0 list-none p-0" role="list">
              {profile.communities.slice(0, 6).map(({ slug, name }) => (
                <li key={slug}>
                  <Link className="profile__person" to={`/communities/${encodeURIComponent(slug)}`}>
                    <CommunityAvatar id={slug} icon={communityIcon(slug)} />
                    <span className="block truncate">{name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Glass>
      )}

      {profile.own && (
        <Glass variant="regular" role="region" className="profile__contacts" aria-labelledby="profile-contacts">
          <div className="profile__contacts-heading">
            <h2 className="m-0" id="profile-contacts">Друзья {profile.contacts.length > 0 && <span>{profile.contacts.length}</span>}</h2>
            {profile.contacts.length > 6 && <Link className="profile__more" to="/friends">Все друзья</Link>}
          </div>
          {profile.contacts.length === 0 ? (
            <div className="profile__empty">
              <UsersRound aria-hidden="true" />
              <p>Здесь появятся ваши друзья</p>
              <Link className="profile__button profile__button--secondary" to="/friends?view=discover"><Search size={16} aria-hidden="true" />Найти людей</Link>
            </div>
          ) : <ul className="profile__people m-0 list-none p-0" role="list">
            {profile.contacts.slice(0, 6).map((contact) => (
              <li key={contact.id}>
                <Link className="profile__person" to={`/friends/${encodeURIComponent(contact.id)}`}>
                  <ChatAvatar name={personName(contact)} src={contact.avatar_url} />
                  <span className="block truncate">{personName(contact)}</span>
                </Link>
              </li>
            ))}
          </ul>}
        </Glass>
      )}

      <ProfileWall key={person.id} person={person} own={profile.own} />
    </section>
  )
}

export function ProfileErrorPage() {
  const retry = useRevalidator()
  const error = useRouteError()
  const missing = isRouteErrorResponse(error) && error.status === 404
  return (
    <section className="profile">
      <div className="profile__card profile__contacts">
        <h1 className="m-0">{missing ? 'Профиль не найден' : 'Профиль недоступен'}</h1>
        <div className="mt-4 flex flex-wrap gap-3">
          {!missing && <button className="profile__button" type="button" disabled={retry.state !== 'idle'} onClick={() => void retry.revalidate()}>Повторить</button>}
          <Link className="profile__button profile__button--secondary" to="/friends">К контактам</Link>
        </div>
      </div>
    </section>
  )
}
