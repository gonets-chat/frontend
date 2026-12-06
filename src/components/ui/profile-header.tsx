import type { ReactNode } from 'react'
import { Glass } from 'glisse'
import '../../pages/profile-page.css'

export function ProfileHeader({ name, detail, avatar, actions, children, glass = false }: {
  name: string
  detail?: ReactNode
  avatar: ReactNode
  actions: ReactNode
  children?: ReactNode
  /** Draw the card with Glisse's glass instead of the plain panel. */
  glass?: boolean
}) {
  const header = (
    <header className={glass ? undefined : 'profile__card'}>
      <div className="profile__cover" aria-hidden="true" />
      <div className="profile__identity">
        {avatar}
        <div className="profile__name min-w-0">
          <h1 id="profile-name" className="m-0 wrap-anywhere">{name}</h1>
          {detail && <div className="profile__username m-0 wrap-anywhere">{detail}</div>}
        </div>
        {actions}
      </div>
      {children}
    </header>
  )
  return glass ? <Glass variant="regular" className="profile__glass">{header}</Glass> : header
}
