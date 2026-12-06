import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AtSign, Check, Copy, Info } from 'lucide-react'
import { Link } from 'react-router'
import { ChatAvatar } from './chat-avatar'
import { personName } from '../../pages/messenger-api'
import type { Person } from '../../pages/messenger-api'
import './profile-card.css'

/** One square button under the name, as the profile windows of Telegram and VK have: an icon over a word. */
export function ProfileTile({ icon, label, pressed, onClick, to, disabled }: {
  icon: ReactNode
  label: string
  pressed?: boolean
  onClick?: () => void
  /** A page of the app to open, in place of `onClick`. */
  to?: string
  disabled?: boolean
}) {
  const content = <><span className="profile-card__tile-icon" aria-hidden="true">{icon}</span><span className="profile-card__tile-label">{label}</span></>
  if (to) return <Link className="profile-card__tile" to={to}>{content}</Link>
  return <button className="profile-card__tile" type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick}>{content}</button>
}

/** Who someone is: a large photo, the name, a status line under it, the buttons, then the @name to copy and the bio. */
export function ProfileCard({ person, status, actions, emptyBio, headingId, onlineStatus = false, level = 2 }: {
  person: Person
  status?: string
  actions?: ReactNode
  /** Shown in place of the bio when there's none, such as a link to write one. */
  emptyBio?: ReactNode
  headingId?: string
  onlineStatus?: boolean
  /** The heading's level: 1 on a profile page, 2 in a window over a page. */
  level?: 1 | 2
}) {
  const Heading = level === 1 ? 'h1' : 'h2'
  const name = personName(person)
  const [copied, setCopied] = useState(false)
  const timer = useRef<number>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copyUsername() {
    try {
      await navigator.clipboard.writeText(`@${person.username}`)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1_500)
    } catch {
      // Without access to the clipboard the name stays on screen to copy by hand.
    }
  }

  return (
    <div className="profile-card">
      <div className="profile-card__top">
        <ChatAvatar className="profile-card__avatar" name={name} src={person.avatar_url} />
        <Heading id={headingId} className="profile-card__name m-0 wrap-anywhere">{name}</Heading>
        {status && <p className="profile-card__status m-0" data-online={onlineStatus || undefined}>{status}</p>}
      </div>
      {actions && <div className="profile-card__tiles">{actions}</div>}
      <ul className="profile-card__rows m-0 list-none p-0" role="list">
        <li className="profile-card__row">
          <AtSign className="profile-card__row-icon" size={20} aria-hidden="true" />
          <span className="profile-card__row-text min-w-0 truncate">{person.username}</span>
          <button className="profile-card__copy" type="button" aria-label={copied ? 'Скопировано' : 'Скопировать имя пользователя'} title={copied ? 'Скопировано' : 'Скопировать'} onClick={() => void copyUsername()}>
            {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          </button>
          <span className="sr-only" role="status">{copied ? 'Имя пользователя скопировано' : ''}</span>
        </li>
        {(person.bio || emptyBio) && (
          <li className="profile-card__row">
            <Info className="profile-card__row-icon" size={20} aria-hidden="true" />
            <span className="profile-card__bio min-w-0 wrap-anywhere whitespace-pre-wrap">{person.bio || emptyBio}</span>
          </li>
        )}
      </ul>
    </div>
  )
}
