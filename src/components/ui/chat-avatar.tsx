type ChatAvatarProps = {
  name: string
  src?: string | null
  group?: boolean
  className?: string
  /** A green dot at the corner, as Telegram and VK show who is online. */
  online?: boolean
}

export function ChatAvatar({ online, ...props }: ChatAvatarProps) {
  if (!online) return <Avatar {...props} />
  return (
    <span className="chat-avatar-status">
      <Avatar {...props} />
      <span className="chat-avatar-status__dot" />
      <span className="sr-only">в сети</span>
    </span>
  )
}

function Avatar({ name, src, group, className = '' }: Omit<ChatAvatarProps, 'online'>) {
  return (
    <span className={`chat-avatar ${className}`} data-tone={avatarTone(name)} aria-hidden="true">
      {group ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 19v-1.3A3.7 3.7 0 0 1 7.2 14h3.6a3.7 3.7 0 0 1 3.7 3.7V19M16 5.2a3 3 0 0 1 0 5.6m1.5 3.4a3.7 3.7 0 0 1 3 3.6V19" />
        </svg>
      ) : Array.from(name)[0]?.toLocaleUpperCase('ru-RU')}
      {src && (
        <img key={src} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }} />
      )}
    </span>
  )
}

function avatarTone(name: string) {
  let hash = 0
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 6
  return hash
}
