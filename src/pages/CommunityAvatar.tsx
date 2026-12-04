import { FeedIcon } from '../components/ui/feed-icon'
import type { FeedIconKind } from '../components/ui/feed-icon'

export function CommunityAvatar({ id, icon, className = '' }: { id: string; icon: FeedIconKind; className?: string }) {
  return <span className={`chat-avatar community-avatar ${className}`} data-community={id} aria-hidden="true"><FeedIcon kind={icon} /></span>
}
