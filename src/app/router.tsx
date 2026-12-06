import { createBrowserRouter } from 'react-router'
import type { ShouldRevalidateFunctionArgs } from 'react-router'
import App, { AppSkeleton } from '../App.tsx'
import { HomeErrorPage, HomePage } from '../pages/HomePage.tsx'
import { loadHome } from '../pages/home-feed'
import { ChatListPage, MessengerErrorPage, MessengerLayout, NewChatPage } from '../pages/ChatListPage.tsx'
import { changeFriendship, loadFriends } from '../pages/friends-api'
import { FriendsPage, FriendsErrorPage } from '../pages/FriendsPage.tsx'
import { ConversationPage } from '../pages/ConversationPage.tsx'
import { NewGroupPage } from '../pages/NewGroupPage.tsx'
import { ProfilePage, ProfileErrorPage } from '../pages/ProfilePage.tsx'
import { loadProfile } from '../pages/profile-api'
import { SettingsPage } from '../pages/SettingsPage.tsx'
import { SettingsSectionPage } from '../pages/SettingsSection.tsx'
import { CommunityErrorPage, CommunityPage } from '../pages/CommunityPage'
import { loadCommunity } from '../pages/community-data'
import { CommunitiesPage } from '../pages/CommunitiesPage'
import { loadCommunities } from '../pages/community-list'
import { AdminErrorPage, AdminPage } from '../pages/AdminPage.tsx'
import { changeAdmin, loadAdmin } from '../pages/admin-api'
import { AuthLayout, LoginPage, RegisterPage } from '../pages/AuthPage.tsx'
import { createDirectChat, loadChats, loadConversation, loadUsers } from '../pages/messenger-api'
import { redirectSignedIn, requireSession, signOut } from './session'
import { onCacheRefreshed } from './loader-cache'

/** The session is checked when the app opens and after a form is sent. Not on every move between
    pages or tabs: that was a trip to the server each time, and any API call that finds the session
    gone refreshes it or leads to the sign-in page anyway. */
function checkSessionAgain({ formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return Boolean(formMethod) && defaultShouldRevalidate
}

/** The tabs of "Друзья" are views of one list, so moving between them reads nothing again. */
function readFriendsAgain({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.pathname !== nextUrl.pathname) return defaultShouldRevalidate
  const current = new URLSearchParams(currentUrl.search)
  const next = new URLSearchParams(nextUrl.search)
  if (current.get('view') === next.get('view')) return defaultShouldRevalidate
  current.delete('view')
  next.delete('view')
  return current.toString() !== next.toString() && defaultShouldRevalidate
}

export const router = createBrowserRouter([
  {
    Component: AuthLayout,
    loader: redirectSignedIn,
    HydrateFallback: () => null,
    children: [
      { path: 'login', Component: LoginPage },
      { path: 'register', Component: RegisterPage },
    ],
  },
  {
    path: '/',
    Component: App,
    loader: requireSession,
    shouldRevalidate: checkSessionAgain,
    action: signOut,
    HydrateFallback: AppSkeleton,
    children: [
      { index: true, Component: HomePage, loader: loadHome, ErrorBoundary: HomeErrorPage },
      { path: 'friends', Component: FriendsPage, loader: loadFriends, shouldRevalidate: readFriendsAgain, action: changeFriendship, ErrorBoundary: FriendsErrorPage },
      { path: 'friends/:userId', Component: ProfilePage, loader: loadProfile, ErrorBoundary: ProfileErrorPage },
      { path: 'profile', Component: ProfilePage, loader: loadProfile, ErrorBoundary: ProfileErrorPage },
      {
        path: 'settings',
        children: [
          { index: true, Component: SettingsPage },
          { path: ':section', Component: SettingsSectionPage },
        ],
      },
      { path: 'admin', Component: AdminPage, loader: loadAdmin, action: changeAdmin, ErrorBoundary: AdminErrorPage },
      { path: 'communities', Component: CommunitiesPage, loader: loadCommunities },
      { path: 'communities/:communityId', Component: CommunityPage, loader: loadCommunity, ErrorBoundary: CommunityErrorPage },
      {
        path: 'messenger',
        Component: MessengerLayout,
        ErrorBoundary: MessengerErrorPage,
        children: [
          { index: true, Component: ChatListPage, loader: loadChats },
          { path: 'new', Component: NewChatPage, loader: loadUsers, action: createDirectChat },
          { path: 'group', Component: NewGroupPage, loader: loadUsers },
          { path: ':chatId', Component: ConversationPage, loader: loadConversation },
        ],
      },
    ],
  },
])

onCacheRefreshed(() => void router.revalidate())
