import { FeedIcon } from '../components/ui/feed-icon'
import type { FeedIconKind } from '../components/ui/feed-icon'

/** A community's picture, or its glyph on its own colour while it has none. */
export function CommunityAvatar({ id, icon, src, className = '' }: {
  id: string
  icon: FeedIconKind
  src?: string | null
  className?: string
}) {
  return (
    <span className={`chat-avatar community-avatar ${className}`} data-community={id} aria-hidden="true">
      <FeedIcon kind={icon} />
      {src && <img key={src} src={src} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true }} />}
    </span>
  )
}
