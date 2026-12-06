import { NavLink, useLocation, useNavigation } from 'react-router'
import { Glass } from 'glisse'
import { useNarrowScreen, useNavStyle } from './display'
import './liquid-glass-navbar.css'

const links = [
  {
    to: '/',
    label: 'Главная',
    icon: 'M3.5 11.2 12 4l8.5 7.2M6 9.6V20h12V9.6M10 20v-5h4v5',
  },
  {
    to: '/messenger',
    label: 'Мессенджер',
    icon: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17H9l-4 3v-3a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5ZM8 9.5h8m-8 3h5',
  },
  {
    to: '/friends',
    label: 'Друзья',
    icon: 'M15 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20m18 0v-1.5a4 4 0 0 0-3-3.9M15 4.2a3.5 3.5 0 0 1 0 6.6M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  },
  {
    to: '/communities',
    label: 'Сообщества',
    icon: 'M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5ZM4 8l8 4.5L20 8M12 12.5v8',
  },
  {
    to: '/profile',
    label: 'Профиль',
    icon: 'M20.5 21v-1.5a4 4 0 0 0-4-4h-9a4 4 0 0 0-4 4V21M16 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  },
]

function Icon({ path, className }: { path: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

/** Which item to light: the page being opened if one is on its way, else the page on screen.
    The link lights at the click, not once a far server has answered. */
function useSelected() {
  const { pathname } = useLocation()
  const navigation = useNavigation()
  const target = navigation.location?.pathname ?? pathname
  return (to: string) => to === '/' ? target === '/' : target === to || target.startsWith(to + '/')
}

// A VK-style menu: a plain list of icon and name down the left, no panel around it.
const listOrder = ['/profile', '/', '/messenger', '/friends', '/communities']

/** The unread count beside "Messenger", as in VK; hidden when there is nothing unread. */
function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <>
      <span className="nav-badge" aria-hidden="true">{count > 99 ? '99+' : count}</span>
      <span className="sr-only">, непрочитанных: {count}</span>
    </>
  )
}

function ListMenu({ unread }: { unread: number }) {
  const selected = useSelected()
  return (
    <nav className="vk-menu" aria-label="Основная навигация">
      <ul className="vk-menu__items m-0 list-none p-0" role="list">
        {listOrder.map((to) => links.find((link) => link.to === to)!).map(({ to, label, icon }) => (
          <li key={to}>
            <NavLink className="vk-menu__link" to={to} end={to === '/'} data-selected={selected(to) || undefined}>
              <Icon className="vk-menu__icon" path={icon} />
              <span>{label}</span>
              {to === '/messenger' && <UnreadBadge count={unread} />}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function LiquidGlassNavbar({ unread = 0 }: { unread?: number }) {
  const style = useNavStyle()
  const narrow = useNarrowScreen()
  // Phones keep the bottom bar in either style: a list down the left doesn't fit there.
  return style === 'list' && !narrow ? <ListMenu unread={unread} /> : <CompactMenu unread={unread} />
}

function CompactMenu({ unread }: { unread: number }) {
  const selected = useSelected()
  return (
    <Glass variant="regular" className="liquid-nav-glass">
      <nav
        className="liquid-nav"
        aria-label="Основная навигация"
      >
        {links.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            className="liquid-nav__link"
            to={to}
            end={to === '/'}
            data-selected={selected(to) || undefined}
          >
            <svg
              aria-hidden="true"
              className="liquid-nav__icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={icon} />
            </svg>
            <span>{label}</span>
            {to === '/messenger' && <UnreadBadge count={unread} />}
          </NavLink>
        ))}
      </nav>
    </Glass>
  )
}
