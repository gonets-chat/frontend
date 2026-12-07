import { useState } from 'react'
import { isRouteErrorResponse, Link, useFetcher, useLoaderData, useRevalidator, useRouteError } from 'react-router'
import { Boxes, Info, MessageCircle, Search, UsersRound } from 'lucide-react'
import { Glass, Modal } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { ProfileCard, ProfileTile } from '../components/ui/profile-card'
import { ProfileHeader } from '../components/ui/profile-header'
import { CommunityAvatar } from './CommunityAvatar'
import { communityIcon } from './community-list'
import { FriendActions } from './FriendActions'
import type { FriendPerson } from './friends-api'
import { presenceLabel } from './last-seen'
import { personName } from './messenger-api'
import { ProfileWall } from './ProfileWall'
import './profile-page.css'
import './profile-sheet.css'
import type { loadProfile } from './profile-api'

function plural(count: number, one: string, few: string, many: string) {
  const last = count % 10
  return count % 100 > 10 && count % 100 < 15 ? many : last === 1 ? one : last >= 2 && last <= 4 ? few : many
}

/** A row of people as round photos with first names, a dot on those online. */
function People({ people }: { people: FriendPerson[] }) {
  return (
    <ul className="profile__people m-0 list-none p-0" role="list">
      {people.map((person) => (
        <li key={person.id}>
          <Link className="profile__person" to={`/friends/${encodeURIComponent(person.id)}`} title={personName(person)}>
            <span className="profile__photo">
              <ChatAvatar name={personName(person)} src={person.avatar_url} />
              {person.is_online && <span className="profile__online" aria-label="в сети" />}
            </span>
            <span className="block w-full truncate">{person.first_name || person.username}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ProfilePage() {
  const profile = useLoaderData<typeof loadProfile>()
  const composer = useFetcher<{ error: string }>()
  const [detailsOpen, setDetailsOpen] = useState(false)
  const { person } = profile
  const name = personName(person)
  const online = profile.own ? profile.contacts.filter(({ is_online }) => is_online) : []

  return (
    <section className="profile profile--person" aria-labelledby="profile-name">
      <ProfileHeader
        glass
        name={name}
        avatar={<ChatAvatar className="profile__avatar" name={name} src={person.avatar_url} />}
        detail={(
          <span className="profile__line">
            <span>@{person.username}</span>
            {!profile.own && <span>{presenceLabel(false, person.last_seen_at)}</span>}
            <button className="profile__details-button" type="button" aria-haspopup="dialog" onClick={() => setDetailsOpen(true)}>
              <Info size={15} aria-hidden="true" />Подробнее
            </button>
          </span>
        )}
        actions={profile.own ? (
          <Link className="profile__button profile__button--secondary" to="/settings/profile">Редактировать профиль</Link>
        ) : (
          <div className="profile__header-actions">
            <composer.Form method="post" action="/messenger/new" aria-busy={composer.state !== 'idle'}>
              <button className="profile__button" type="submit" name="userId" value={person.id} disabled={composer.state !== 'idle'}>
                <MessageCircle size={17} aria-hidden="true" />Написать
              </button>
            </composer.Form>
            <FriendActions userId={person.id} friendship={profile.friendship} inProfile />
          </div>
        )}
      >
        {person.bio && <p className="profile__bio m-0">{person.bio}</p>}
        {composer.data?.error && <p className="profile__notice" role="alert">{composer.data.error}</p>}
      </ProfileHeader>

      <div className="profile__columns" data-single={!profile.own || undefined}>
        {profile.own && (
          <aside className="profile__side" aria-label="Друзья и подписки">
            {online.length > 0 && (
              <Glass variant="regular" role="region" className="profile__contacts" aria-labelledby="profile-online">
                <h2 className="m-0" id="profile-online">Друзья онлайн <span>{online.length}</span></h2>
                <People people={online.slice(0, 6)} />
              </Glass>
            )}

            <Glass variant="regular" role="region" className="profile__contacts" aria-labelledby="profile-contacts">
              <div className="profile__contacts-heading">
                <h2 className="m-0" id="profile-contacts">Друзья {profile.contacts.length > 0 && <span>{profile.contacts.length}</span>}</h2>
                {profile.contacts.length > 6 && <Link className="profile__more" to="/friends">Все</Link>}
              </div>
              {profile.contacts.length === 0 ? (
                <div className="profile__empty">
                  <UsersRound aria-hidden="true" />
                  <p>Здесь появятся ваши друзья</p>
                  <Link className="profile__button profile__button--secondary" to="/friends?view=discover"><Search size={16} aria-hidden="true" />Найти людей</Link>
                </div>
              ) : <People people={profile.contacts.slice(0, 6)} />}
            </Glass>

            <Glass variant="regular" role="region" className="profile__contacts" aria-labelledby="profile-communities">
              <div className="profile__contacts-heading">
                <h2 className="m-0" id="profile-communities">Подписки {profile.communities.length > 0 && <span>{profile.communities.length}</span>}</h2>
                <Link className="profile__more" to="/communities">Все</Link>
              </div>
              {profile.communities.length === 0 ? (
                <p className="profile__hint m-0">Вы пока ни на что не подписаны.</p>
              ) : (
                <ul className="profile__subscriptions m-0 list-none p-0" role="list">
                  {profile.communities.slice(0, 5).map(({ slug, name: title, description, members_count, avatar_url }) => (
                    <li key={slug}>
                      <Link className="profile__subscription" to={`/communities/${encodeURIComponent(slug)}`}>
                        <CommunityAvatar id={slug} icon={communityIcon(slug)} src={avatar_url} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{title}</span>
                          <span className="profile__subscription-note block truncate">
                            {description || `${members_count} ${plural(members_count, 'подписчик', 'подписчика', 'подписчиков')}`}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Glass>
          </aside>
        )}

        <ProfileWall key={person.id} person={person} own={profile.own} />
      </div>

      {detailsOpen && (
        <Modal open onOpenChange={(open) => { if (!open) setDetailsOpen(false) }} title="Подробная информация" size="md" className="profile-sheet">
          <ProfileCard
            person={person}
            status={profile.own ? undefined : presenceLabel(false, person.last_seen_at)}
            emptyBio={profile.own && <Link className="profile__add-bio" to="/settings/profile">Добавить описание</Link>}
            actions={profile.own ? (
              <>
                <ProfileTile icon={<UsersRound size={22} />} label={`${profile.contacts.length} ${plural(profile.contacts.length, 'друг', 'друга', 'друзей')}`} to="/friends" />
                <ProfileTile icon={<Boxes size={22} />} label={`${profile.communities.length} ${plural(profile.communities.length, 'подписка', 'подписки', 'подписок')}`} to="/communities" />
              </>
            ) : undefined}
          />
        </Modal>
      )}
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
