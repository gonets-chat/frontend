import { useEffect, useEffectEvent, useState } from 'react'
import { Outlet, useMatch, useNavigate } from 'react-router'
import { Button } from 'glisse'
import { LiquidGlassNavbar } from './components/ui/liquid-glass-navbar'
import { useAccount } from './app/use-account-name'
import { useMessageNotifications } from './app/use-message-notifications'
import { useUnreadCount } from './app/use-unread-count'
import { ChatAvatar } from './components/ui/chat-avatar'
import { createMessengerSocket } from './pages/messenger-socket'
import './App.css'

function App() {
  const [socket] = useState(createMessengerSocket)
  const navigate = useNavigate()
  // On phones the account button shows only on the profile and settings pages.
  const profileMatch = useMatch('/profile')
  const settingsMatch = useMatch('/settings/*')
  const ownProfile = profileMatch !== null || settingsMatch !== null
  const unread = useUnreadCount(socket)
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
      <main className="app-main">
        <Outlet context={socket} />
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
        icon={<ChatAvatar className="app-account__avatar" name={name} src={avatar} />}
      >
        <span className="app-account__name" title={name}>{name}</span>
      </Button>
    </div>
  )
}

export default App
