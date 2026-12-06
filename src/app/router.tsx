import { createBrowserRouter } from 'react-router'
import App from '../App.tsx'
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
import { AuthLayout, LoginPage, RegisterPage } from '../pages/AuthPage.tsx'
import { createDirectChat, loadChats, loadConversation, loadUsers } from '../pages/messenger-api'
import { redirectSignedIn, requireSession, signOut } from './session'
import { onCacheRefreshed } from './loader-cache'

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
    action: signOut,
    HydrateFallback: () => null,
    children: [
      { index: true, Component: HomePage, loader: loadHome, ErrorBoundary: HomeErrorPage },
      { path: 'friends', Component: FriendsPage, loader: loadFriends, action: changeFriendship, ErrorBoundary: FriendsErrorPage },
      { path: 'friends/:userId', Component: ProfilePage, loader: loadProfile, ErrorBoundary: ProfileErrorPage },
      { path: 'profile', Component: ProfilePage, loader: loadProfile, ErrorBoundary: ProfileErrorPage },
      {
        path: 'settings',
        children: [
          { index: true, Component: SettingsPage },
          { path: ':section', Component: SettingsSectionPage },
        ],
      },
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
