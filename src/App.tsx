import { useEffect, useEffectEvent, useState } from 'react'
import { Outlet, useLocation, useNavigate, useNavigation } from 'react-router'
import { Button } from 'glisse'
import { Settings } from 'lucide-react'
import { LiquidGlassNavbar } from './components/ui/liquid-glass-navbar'
import { useAccount } from './app/use-account-name'
import { useMessageNotifications } from './app/use-message-notifications'
import { useUnreadCount } from './app/use-unread-count'
import { ChatAvatar } from './components/ui/chat-avatar'
import { PageSkeleton } from './components/ui/page-skeleton'
import { createMessengerSocket } from './pages/messenger-socket'
import './App.css'

/** The page being opened, once it has taken longer than a blink: then its grey outline takes the
    screen until the data comes. Pages read from the cache open before that, with no outline. */
function useSlowPage() {
  const { pathname } = useLocation()
  const navigation = useNavigation()
  const target = navigation.state === 'loading' && navigation.location && navigation.location.pathname !== pathname
    ? navigation.location.pathname
    : undefined
  const [slow, setSlow] = useState<string>()

  useEffect(() => {
    if (!target) return
    const timer = window.setTimeout(() => setSlow(target), 150)
    return () => window.clearTimeout(timer)
  }, [target])

  return target && slow === target ? target : undefined
}

function App() {
  const [socket] = useState(createMessengerSocket)
  const navigate = useNavigate()
  // On phones the account button, a gear to the settings, shows only on your own profile:
  // the settings themselves open with your account at the top.
  // The page being opened counts already, so the gear doesn't linger over another page's outline.
  const { pathname } = useLocation()
  const pendingPath = useNavigation().location?.pathname
  const ownProfile = (pendingPath ?? pathname) === '/profile'
  const unread = useUnreadCount(socket)
  const slowPage = useSlowPage()
  useMessageNotifications(socket)

  // The unread number leads the tab's title, as in VK, so it shows while the tab is in the background.
  useEffect(() => {
    const title = document.title.replace(/^\(\d+\+?\) /, '')
    document.title = unread > 0 ? `(${unread > 99 ? '99+' : unread}) ${title}` : title
    return () => { document.title = title }
  }, [unread])
  const onSessionExpired = useEffectEvent(() => {
    const { pathname, search } = window.location
    const next = pathname + search
    void navigate(`/login?${new URLSearchParams({ next })}`, { replace: true })
  })

  useEffect(() => socket.start(() => onSessionExpired()), [socket])

  return (
    <div className="app-shell" data-account-page={ownProfile}>
      <div className="app-navigation">
        <LiquidGlassNavbar unread={unread} />
      </div>
      <main className="app-main" aria-busy={Boolean(slowPage)}>
        {slowPage ? <PageSkeleton path={slowPage} /> : <Outlet context={socket} />}
      </main>
      <AccountMenu />
    </div>
  )
}

// Opens the settings page; it's the only way there.
function AccountMenu() {
  const { name, avatar } = useAccount()
  const navigate = useNavigate()

  return (
    <div className="app-account">
      <Button
        className="app-account__trigger"
        size="lg"
        aria-label={`Настройки, ${name}`}
        onClick={() => void navigate('/settings')}
        icon={<>
          <ChatAvatar className="app-account__avatar" name={name} src={avatar} />
          <Settings className="app-account__gear" size={20} aria-hidden="true" />
        </>}
      >
        <span className="app-account__name" title={name}>{name}</span>
      </Button>
    </div>
  )
}

/** The first screen while the app checks the session and reads the page: the menu and the page's outline. */
export function AppSkeleton() {
  const { pathname } = useLocation()
  return (
    <div className="app-shell">
      <div className="app-navigation">
        <LiquidGlassNavbar />
      </div>
      <main className="app-main" aria-busy="true">
        <PageSkeleton path={pathname} />
      </main>
    </div>
  )
}

export default App
