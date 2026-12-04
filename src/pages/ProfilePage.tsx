import { Suspense } from 'react'
import { Await, isRouteErrorResponse, Link, useFetcher, useLoaderData, useRevalidator, useRouteError } from 'react-router'
import { MessageCircle, Search, UsersRound } from 'lucide-react'
import { Glass } from 'glisse'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { FriendActions } from './FriendActions'
import { ProfileHeader } from '../components/ui/profile-header'
import { personName } from './messenger-api'
import type { loadProfile } from './profile-api'

export function ProfilePage() {
  const profile = useLoaderData<typeof loadProfile>()
  const composer = useFetcher<{ error: string }>()
  const name = personName(profile.person)

  return (
    <section className="profile" aria-labelledby="profile-name">
      <ProfileHeader
        name={name}
        detail={`@${profile.person.username}`}
        avatar={<ChatAvatar className="profile__avatar" name={name} src={profile.person.avatar_url} />}
        actions={profile.own ? (
          <Link className="profile__button profile__button--secondary" to="/friends"><UsersRound size={17} aria-hidden="true" />Мои друзья</Link>
        ) : (
          <div className="flex min-w-0 flex-wrap gap-2">
            <FriendActions userId={profile.person.id} friendship={profile.friendship} inProfile />
            <composer.Form method="post" action="/messenger/new" aria-busy={composer.state !== 'idle'}>
              <button className="profile__button profile__button--secondary" type="submit" name="userId" value={profile.person.id} disabled={composer.state !== 'idle'}><MessageCircle size={17} aria-hidden="true" />Написать</button>
            </composer.Form>
          </div>
        )}
      >
        {profile.person.bio && <p className="profile__bio m-0">{profile.person.bio}</p>}
        {composer.data?.error && <p className="profile__notice" role="alert">{composer.data.error}</p>}
      </ProfileHeader>

      {profile.own && (
        <Suspense fallback={null}>
          <Await resolve={profile.contacts} errorElement={null}>
            {(contacts: Awaited<typeof profile.contacts>) => (
              <section aria-labelledby="profile-contacts">
                <Glass variant="regular" className="profile__contacts">
                  <div className="profile__contacts-heading">
                    <h2 className="m-0" id="profile-contacts">Друзья {contacts.length > 0 && <span>{contacts.length}</span>}</h2>
                    {contacts.length > 6 && <Link className="profile__more" to="/friends">Все друзья</Link>}
                  </div>
                  {contacts.length === 0 ? (
                    <div className="profile__empty">
                      <UsersRound aria-hidden="true" />
                      <p>Здесь появятся ваши друзья</p>
                      <Link className="profile__button profile__button--secondary" to="/friends?view=discover"><Search size={16} aria-hidden="true" />Найти людей</Link>
                    </div>
                  ) : <ul className="profile__people m-0 list-none p-0" role="list">
                    {contacts.slice(0, 6).map((contact) => (
                      <li key={contact.id}>
                        <Link className="profile__person" to={`/friends/${encodeURIComponent(contact.id)}`}>
                          <ChatAvatar name={personName(contact)} src={contact.avatar_url} />
                          <span className="block truncate">{personName(contact)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>}
                </Glass>
              </section>
            )}
          </Await>
        </Suspense>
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
