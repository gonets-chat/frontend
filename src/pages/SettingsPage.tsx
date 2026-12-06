import { Glass } from 'glisse'
import { useEffect, useState } from 'react'
import { ChevronRight, LogOut, ShieldCheck } from 'lucide-react'
import { Link, useFetcher } from 'react-router'
import { useAccount } from '../app/use-account-name'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { isAdmin } from './admin-api'
import { getCurrentProfile } from './profile-api'
import { settingsSections } from './settings-registry'
import './settings-page.css'

/** The settings menu: who you are, then one row for each page of settings. */
export function SettingsPage() {
  const { name, avatar } = useAccount()
  const [username, setUsername] = useState('')
  const [admin, setAdmin] = useState(false)
  const logout = useFetcher<{ error: string }>()

  useEffect(() => {
    const controller = new AbortController()
    getCurrentProfile(controller.signal).then((person) => setUsername(person.username)).catch(() => undefined)
    // The admin row shows only to those the server lets into the admin panel.
    isAdmin(controller.signal).then(setAdmin).catch(() => undefined)
    return () => controller.abort()
  }, [])

  return (
    <section className="settings" aria-labelledby="settings-title">
      <Glass variant="regular" className="settings__card settings__account">
        <ChatAvatar className="settings__avatar" name={name} src={avatar} />
        <div className="min-w-0">
          <h1 id="settings-title" className="m-0 truncate">{name}</h1>
          {username && <p className="settings__muted m-0 truncate">@{username}</p>}
        </div>
      </Glass>

      <Glass variant="regular" role="navigation" className="settings__card settings__menu" aria-label="Разделы настроек">
        {settingsSections.map(({ id, title, hint, icon: Icon }) => (
          <Link key={id} className="settings__row settings__menu-row" to={id}>
            <span className="settings__menu-icon" aria-hidden="true"><Icon size={20} /></span>
            <span className="min-w-0">
              {title}
              <span className="settings__muted settings__hint-inline">{hint}</span>
            </span>
            <ChevronRight className="settings__row-end" size={18} aria-hidden="true" />
          </Link>
        ))}
      </Glass>

      {admin && (
        <Glass variant="regular" role="navigation" className="settings__card settings__menu" aria-label="Администрирование">
          <Link className="settings__row settings__menu-row" to="/admin">
            <span className="settings__menu-icon" aria-hidden="true"><ShieldCheck size={20} /></span>
            <span className="min-w-0">
              Админ-панель
              <span className="settings__muted settings__hint-inline">Люди, посты, сообщества, статистика</span>
            </span>
            <ChevronRight className="settings__row-end" size={18} aria-hidden="true" />
          </Link>
        </Glass>
      )}

      <Glass variant="regular" role="region" className="settings__card" aria-label="Аккаунт">
        <logout.Form method="post" action="/">
          <button className="settings__row settings__row--danger" type="submit" disabled={logout.state !== 'idle'}>
            <LogOut size={20} aria-hidden="true" />
            <span>{logout.state === 'idle' ? 'Выйти' : 'Выходим…'}</span>
          </button>
        </logout.Form>
        {logout.data?.error && <p className="settings__muted m-0" role="alert">{logout.data.error}</p>}
      </Glass>
    </section>
  )
}
