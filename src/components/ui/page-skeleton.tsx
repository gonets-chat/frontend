import type { CSSProperties } from 'react'
import { Glass } from 'glisse'
import './page-skeleton.css'

/** A grey placeholder in the shape of what's coming: a line of text, a photo, a button. */
function Bone({ width = '100%', height = '0.875rem', round = false, style, className = '' }: {
  width?: string
  height?: string
  round?: boolean
  style?: CSSProperties
  className?: string
}) {
  return <span className={`skeleton ${className}`} data-round={round || undefined} style={{ width, height, ...style }} />
}

function Avatar({ size = '2.75rem' }: { size?: string }) {
  return <Bone width={size} height={size} round />
}

/** A person or chat in a list: a photo and two lines. */
function Row({ wide = '60%', narrow = '35%' }: { wide?: string; narrow?: string }) {
  return (
    <div className="skeleton-row">
      <Avatar />
      <div className="skeleton-lines">
        <Bone width={wide} />
        <Bone width={narrow} height="0.75rem" />
      </div>
    </div>
  )
}

function PostSkeleton() {
  return (
    <div className="skeleton-post">
      <div className="skeleton-row">
        <Avatar size="2.5rem" />
        <Bone width="35%" />
      </div>
      <Bone width="92%" />
      <Bone width="68%" />
      <div className="skeleton-inline">
        <Bone width="3.25rem" height="1.875rem" round />
        <Bone width="3.25rem" height="1.875rem" round />
      </div>
    </div>
  )
}

function Feed() {
  return (
    <div className="home skeleton-page">
      <div className="skeleton-columns">
        <div className="skeleton-stack">
          <Glass variant="regular" className="skeleton-composer skeleton-row"><Avatar size="2.25rem" /><Bone width="30%" /></Glass>
          <Glass variant="regular" className="skeleton-card skeleton-stack">
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </Glass>
        </div>
        <Glass variant="regular" className="skeleton-card skeleton-stack skeleton-side">
          <Bone width="55%" height="1rem" />
          {[0, 1, 2, 3].map((index) => <Row key={index} wide="70%" narrow="0" />)}
        </Glass>
      </div>
    </div>
  )
}

function ChatList() {
  return (
    <div className="messenger">
      <div className="skeleton-chats">
        <Bone height="2.5rem" round />
        <Glass variant="regular" className="skeleton-card skeleton-stack">
          {[72, 55, 80, 48, 66, 58, 75].map((width) => <Row key={width} wide={`${width}%`} narrow={`${width - 20}%`} />)}
        </Glass>
      </div>
    </div>
  )
}

/** Grey message bubbles, theirs on the left and yours on the right. */
export function BubblesSkeleton() {
  return (
    <div className="skeleton-bubbles">
      {(['in', 'in', 'out', 'in', 'out', 'out'] as const).map((side, index) => (
        <Bone key={index} width={`${[46, 30, 52, 38, 28, 44][index]}%`} height="2.25rem" style={{ alignSelf: side === 'out' ? 'flex-end' : 'flex-start', borderRadius: '1.125rem' }} />
      ))}
    </div>
  )
}

function Conversation() {
  return (
    <div className="messenger">
      <section className="skeleton-conversation">
        <Glass variant="regular" className="skeleton-card skeleton-row skeleton-conversation__header">
          <Avatar size="2.25rem" />
          <div className="skeleton-lines"><Bone width="30%" /><Bone width="20%" height="0.75rem" /></div>
        </Glass>
        <BubblesSkeleton />
        <Bone height="2.75rem" round />
      </section>
    </div>
  )
}

function Friends() {
  return (
    <div className="home skeleton-page">
      <Glass variant="regular" className="skeleton-card skeleton-stack skeleton-narrow">
        <Bone height="2.25rem" round />
        <Bone height="2.5rem" round />
        {[64, 50, 72, 58, 45].map((width) => <Row key={width} wide={`${width}%`} narrow="25%" />)}
      </Glass>
    </div>
  )
}

function Communities() {
  return (
    <div className="home skeleton-page">
      <Glass variant="regular" className="skeleton-card skeleton-stack skeleton-narrow">
        <Bone width="40%" height="1.25rem" />
        <Bone height="2.5rem" round />
      </Glass>
      <div className="skeleton-grid skeleton-narrow">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <Glass key={index} variant="regular" className="skeleton-card skeleton-row"><Avatar /><div className="skeleton-lines"><Bone width="55%" /><Bone width="35%" height="0.75rem" /></div></Glass>
        ))}
      </div>
    </div>
  )
}

function Profile() {
  return (
    <div className="profile skeleton-page">
      <Glass variant="regular" className="skeleton-card skeleton-profile">
        <Bone className="skeleton-profile__cover" height="8rem" style={{ borderRadius: '1rem' }} />
        <div className="skeleton-row skeleton-profile__identity">
          <Bone className="skeleton-profile__avatar" width="6rem" height="6rem" round />
          <div className="skeleton-lines"><Bone width="45%" height="1.375rem" /><Bone width="30%" height="0.75rem" /></div>
        </div>
      </Glass>
      <div className="skeleton-columns">
        <Glass variant="regular" className="skeleton-card skeleton-stack"><PostSkeleton /></Glass>
        <Glass variant="regular" className="skeleton-card skeleton-stack skeleton-side">
          <Bone width="45%" height="1rem" />
          <div className="skeleton-inline">{[0, 1, 2].map((index) => <Avatar key={index} size="3.25rem" />)}</div>
        </Glass>
      </div>
    </div>
  )
}

/** The page at `path` drawn in grey while its data is on the way, so the screen answers at once. */
export function PageSkeleton({ path }: { path: string }) {
  const page = path === '/' ? <Feed />
    : path === '/messenger' ? <ChatList />
    : path.startsWith('/messenger/') ? (path === '/messenger/new' || path === '/messenger/group' ? <ChatList /> : <Conversation />)
    : path === '/friends' ? <Friends />
    : path.startsWith('/friends/') || path === '/profile' || path.startsWith('/communities/') ? <Profile />
    : path === '/communities' ? <Communities />
    : <Friends />
  // The page's own wrapper stays the main area's direct child: its layout rules look for it there.
  return <>{page}<span className="sr-only" role="status">Загрузка…</span></>
}
