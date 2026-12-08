import { ChatAvatar } from '../components/ui/chat-avatar'
import { clearCache } from '../app/loader-cache'
import { CornerUpLeft, FileText, Paperclip, UsersRound, X } from 'lucide-react'
import { memo, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link, useLoaderData, useOutletContext, useRevalidator } from 'react-router'
import { Button, Glass } from 'glisse'
import { PhotoViewer } from '../components/ui/photo-viewer'
import type { Photo } from '../components/ui/photo-viewer'
import { readChatDraft, writeChatDraft } from './chat-drafts'
import type { ChatDraft } from './chat-drafts'
import { GroupInfo } from './GroupInfo'
import { ProfileSheet } from './ProfileSheet'
import { MessageActions } from './MessageActions'
import { MessageList } from './MessageList'
import type { MessageHandlers } from './MessageList'
import { presenceLabel } from './last-seen'
import { attachmentLimit, getChatPresence, getLatestMessages, getMessagePage, messageLimit, personName, readMessage, sendAttachment } from './messenger-api'
import { BubblesSkeleton } from '../components/ui/page-skeleton'
import type { ChatMessage, loadConversation, MessagePage, Person } from './messenger-api'
import type { MessengerState } from './ChatListPage'
import { useTyping } from './use-typing'
import { usePresence } from './use-chat-presence'
import { chatEncrypted, encryptFile, useE2E, withCipher } from '../app/e2e'

function participantsWord(count: number) {
  const last = count % 10
  if (count % 100 >= 11 && count % 100 <= 14) return 'участников'
  return last === 1 ? 'участник' : last >= 2 && last <= 4 ? 'участника' : 'участников'
}

/** Re-renders every 30 s while mounted: "N мин. назад" labels go stale. */
function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(clock)
  }, [])
  return now
}

/** The line under the title. Only this label follows the clock, not the whole conversation. */
const ConversationDetails = memo(function ConversationDetails({ typing, direct, online, lastSeen, memberCount, onlineCount }: {
  typing: string | undefined
  direct: boolean
  online: boolean
  lastSeen: string | null
  memberCount: number
  /** In a group: how many of the others are online now. */
  onlineCount: number
}) {
  return (
    <p className="conversation__details m-0" data-typing={typing ? true : undefined} data-online={direct && online || undefined} aria-live="polite">
      {typing ?? (direct ? <PresenceLabel online={online} lastSeen={lastSeen} /> : `${memberCount} ${participantsWord(memberCount)}${onlineCount ? `, ${onlineCount} в сети` : ''}`)}
    </p>
  )
})

function PresenceLabel({ online, lastSeen }: { online: boolean; lastSeen: string | null }) {
  return presenceLabel(online, lastSeen, useClock())
}

/** A profile sheet whose status line keeps up with the clock. */
function LiveProfileSheet({ online, lastSeen, ...props }: Omit<Parameters<typeof ProfileSheet>[0], 'status' | 'online'> & { online: boolean; lastSeen: string | null | undefined }) {
  return <ProfileSheet {...props} online={online} status={presenceLabel(online, lastSeen ?? null, useClock())} />
}

export function ConversationPage() {
  const { chat, history } = useLoaderData<typeof loadConversation>()
  return <Conversation key={chat.id} chat={chat} history={history} />
}

function Conversation({ chat, history }: Awaited<ReturnType<typeof loadConversation>>) {
  const { socket, realtimeUnavailable } = useOutletContext<MessengerState>()
  const userId = chat.currentUserId
  const [draft, setDraft] = useState(() => readChatDraft(userId, chat.id))
  const draftRef = useRef(draft)
  const [incoming, setIncoming] = useState(() => new Map<string, ChatMessage | null>())
  const [edits, setEdits] = useState(() => new Map<string, ChatMessage>())
  // Messages on their way, by client id: shown at once, until the server's copy comes.
  const [outbox, setOutbox] = useState(() => new Map<string, ChatMessage>())
  const [action, setAction] = useState<ChatMessage>()
  const [photo, setPhoto] = useState<Photo>()
  const actionTrigger = useRef<HTMLButtonElement | null>(null)
  const [readThrough, setReadThrough] = useState<Record<string, string>>({})
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const [atBottom, setAtBottom] = useState(true)
  const [syncCount, setSyncCount] = useState(0)
  const [unreadDivider] = useState(() => chat.type === 'direct'
    ? history.items.find((message) => message.sender_id !== userId && !message.is_read)?.id
    : undefined)
  const [older, setOlder] = useState<MessagePage>()
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [attachment, setAttachment] = useState<{ file: File; preview?: string }>()
  const historyRequest = useRef<AbortController | null>(null)
  const syncedThrough = useRef(history.items.at(-1)?.id ?? '00000000-0000-0000-0000-000000000000')
  const scrollAnchor = useRef<{ id: string; top: number } | null>(null)
  const followingLatest = useRef(true)
  const headerRef = useRef<HTMLElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const members = useMemo(() => new Map(chat.members.map((member) => [member.user_id, member.user])), [chat.members])
  // Who of the others is online: the socket's latest word, else what the chat said when it loaded.
  const presence = usePresence(socket)
  const onlineIds = useMemo(() => new Set(chat.members
    .filter(({ user_id, is_online }) => user_id !== userId && (presence.get(user_id) ?? is_online === true))
    .map(({ user_id }) => user_id)), [chat.members, presence, userId])
  const typing = useTyping(socket)
  const [replyTo, setReplyTo] = useState<ChatMessage>()
  const [infoOpen, setInfoOpen] = useState(false)
  // Whose profile window is open: the person in a direct chat, or a member of a group.
  const [profileOf, setProfileOf] = useState<Person>()
  const revalidator = useRevalidator()
  // New messages here are encrypted when every member has turned encryption on.
  const { status: e2eState } = useE2E()
  const [encrypted, setEncrypted] = useState(false)
  useEffect(() => {
    let alive = true
    void chatEncrypted(chat.id, true).then((value) => { if (alive) setEncrypted(value) }, () => undefined)
    return () => { alive = false }
  }, [chat.id, chat.members, e2eState])

  // Members or the title of this group changed (maybe by someone else): read the chat again.
  useEffect(() => socket.subscribeChatChanged((changedId) => {
    if (changedId === chat.id) {
      clearCache('chat')
      void revalidator.revalidate()
    }
  }), [socket, chat.id, revalidator])
  const lastTypingSent = useRef(0)
  const [peerStatus, setPeerStatus] = useState(() => ({
    online: chat.members.find((member) => member.user_id === chat.peer?.id)?.is_online === true,
    lastSeen: chat.peer?.last_seen_at ?? null,
  }))
  const peerId = chat.peer?.id

  useEffect(() => {
    if (!peerId) return
    const controller = new AbortController()
    const unsubscribe = socket.subscribePresence((update) => {
      if (update) {
        if (update.user_id === peerId) {
          setPeerStatus((current) => ({ online: update.is_online, lastSeen: update.last_seen_at ?? current.lastSeen }))
        }
        return
      }
      // The connection was (re)established: the statuses may have changed meanwhile.
      void getChatPresence(controller.signal).then((online) => {
        if (online.has(peerId)) setPeerStatus((current) => ({ ...current, online: online.get(peerId) === true }))
      }).catch(() => undefined)
    })
    return () => {
      unsubscribe()
      controller.abort()
    }
  }, [socket, peerId])

  const typingNames = [...(typing.get(chat.id)?.keys() ?? [])].filter((id) => id !== userId)
  const typingLabel = !typingNames.length
    ? undefined
    : chat.type === 'direct'
      ? 'печатает…'
      : typingNames.length === 1
        ? `${members.get(typingNames[0]!)?.first_name ?? 'Участник'} печатает…`
        : `${typingNames.length} печатают…`
  const messages = useMemo(() => {
    const messagesById = new Map<string, ChatMessage>()
    for (const message of [...(older?.items ?? []), ...history.items]) messagesById.set(message.id, message)
    for (const [id, message] of incoming) {
      if (message) messagesById.set(id, message)
      else messagesById.delete(id)
    }
    for (const [id, edit] of edits) {
      const current = messagesById.get(id)
      if (current && (edit.edited_at ?? '') >= (current.edited_at ?? '')) {
        messagesById.set(id, { ...edit, is_read: edit.is_read || current.is_read })
      }
    }
    // A photo you just sent keeps its local copy: no reload, no jump while the server's one decrypts.
    const sentFiles = new Map([...outbox.values()].filter(({ localFile }) => localFile).map(({ client_id, localFile }) => [client_id, localFile]))
    const delivered = [...messagesById.values()].sort((a, b) => a.id.localeCompare(b.id)).map((message) => {
      const localFile = message.sender_id === userId ? sentFiles.get(message.client_id) : undefined
      return localFile ? { ...message, localFile } : message
    })
    const arrived = new Set(delivered.filter(({ sender_id }) => sender_id === userId).map(({ client_id }) => client_id))
    return [...delivered, ...[...outbox.values()].filter(({ client_id }) => !arrived.has(client_id))]
  }, [older, history.items, incoming, edits, outbox, userId])
  const lastId = messages.at(-1)?.id
  // The history the chat opened with shows once it is decrypted, under a grey outline until then.
  // Messages that come later decrypt in their own row: the list doesn't blink away for them.
  const decrypting = history.items.some((message) => message.e2e && (e2eState === 'loading' || readMessage(message).secure === 'pending'))
  const lastDeliveredId = messages.findLast(({ pending }) => !pending)?.id
  const hasOlder = older?.has_more ?? history.has_more
  const ownReadThrough = userId ? readThrough[userId] : undefined
  // A group is read per person, not per message: the latest message from others counts as the mark.
  const unread = !userId ? undefined : chat.type === 'group'
    ? messages.findLast((message) => message.sender_id !== userId && message.id > (ownReadThrough ?? ''))?.id
    : messages.findLast((message) =>
      message.sender_id !== userId && !message.is_read && message.id > (ownReadThrough ?? ''),
    )?.id ?? (!ownReadThrough && chat.unread_count ? lastDeliveredId : undefined)
  const receivedDraft = useMemo(() => Boolean(userId && draft.clientId && messages.some((message) =>
    message.sender_id === userId && message.client_id === draft.clientId,
  )), [messages, userId, draft.clientId])
  const loadedMessages = useEffectEvent(() => messages)

  function startReply(message: ChatMessage) {
    setReplyTo(message)
    inputRef.current?.focus()
  }

  function replyAuthor(senderId: string) {
    if (senderId === userId) return 'Вы'
    const person = members.get(senderId)
    return person ? personName(person) : 'Участник'
  }

  // Only refs and state setters inside, so one object serves every render and the list can skip them.
  const [messageHandlers] = useState<MessageHandlers>(() => ({
    openActions(message, trigger) {
      if (message.pending) return
      actionTrigger.current = trigger
      setAction(message)
    },
    reply(message) {
      if (message.pending) return
      setReplyTo(message)
      inputRef.current?.focus()
    },
    /** Scrolls to the quoted message and lights it up for a moment. */
    jumpTo(messageId) {
      const row = historyRef.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(messageId)}"]`)
      if (!row) return
      row.scrollIntoView({ block: 'center', behavior: 'smooth' })
      row.dataset.flash = ''
      window.setTimeout(() => delete row.dataset.flash, 1_500)
    },
    openPhoto: setPhoto,
    openProfile: setProfileOf,
    photoLoaded() {
      const region = historyRef.current
      if (region && followingLatest.current) region.scrollTop = region.scrollHeight
    },
  }))

  function closeActions() {
    setAction(undefined)
    requestAnimationFrame(() => {
      const trigger = actionTrigger.current
      const target = trigger?.isConnected ? trigger : inputRef.current
      target?.focus({ preventScroll: true })
    })
  }

  function clearSentDraft(clientId: string) {
    if (readChatDraft(userId, chat.id).clientId === clientId) writeChatDraft(userId, chat.id, { text: '' })
    if (draftRef.current.clientId !== clientId) return
    draftRef.current = { text: '' }
    setDraft(draftRef.current)
    setAttachment(undefined)
    setSendError('')
  }

  const clearConfirmedDraft = useEffectEvent(clearSentDraft)

  useLayoutEffect(() => {
    const header = headerRef.current
    const footer = footerRef.current
    const region = historyRef.current
    if (!header || !footer || !region) return

    const measureControls = () => {
      region.style.setProperty('--chat-header-height', `${header.getBoundingClientRect().height}px`)
      region.style.setProperty('--chat-footer-height', `${footer.getBoundingClientRect().height}px`)
      if (followingLatest.current) region.scrollTop = region.scrollHeight
    }

    measureControls()
    const observer = new ResizeObserver(measureControls)
    observer.observe(header)
    observer.observe(footer)
    observer.observe(region, { box: 'border-box' })
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const region = historyRef.current
    if (region && followingLatest.current) region.scrollTop = region.scrollHeight
  }, [lastId, decrypting])

  useLayoutEffect(() => {
    const region = historyRef.current
    const anchor = scrollAnchor.current
    // Found again by id: older messages can move the row into a merged bubble, which remounts it.
    const row = anchor && region?.querySelector(`[data-message-id="${CSS.escape(anchor.id)}"]`)
    if (region && anchor && row) region.scrollTop += row.getBoundingClientRect().top - anchor.top
    scrollAnchor.current = null
  }, [older])

  useEffect(() => () => historyRequest.current?.abort(), [])

  useEffect(() => {
    const preview = attachment?.preview
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [attachment])

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Messages that came back from the server stay in the outbox, hidden: a few per visit.
  // Their file links go when the chat closes.
  const outboxRef = useRef(outbox)
  outboxRef.current = outbox
  useEffect(() => () => {
    for (const { localFile } of outboxRef.current.values()) if (localFile) URL.revokeObjectURL(localFile)
  }, [])

  useEffect(() => {
    if (receivedDraft && draft.clientId) clearConfirmedDraft(draft.clientId)
  }, [draft.clientId, receivedDraft])

  useEffect(() => {
    if (!userId || !unread || !visible || !atBottom) return
    let active = true
    const timer = window.setTimeout(() => {
      void socket.markRead(chat.id, unread).then(() => {
        if (active) setReadThrough((current) => current[userId] >= unread ? current : { ...current, [userId]: unread })
      }).catch(() => { /* History is synced and unread messages are retried on reconnect. */ })
    }, 80)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [chat.id, socket, unread, userId, visible, atBottom, syncCount])

  useEffect(() => {
    let sync: AbortController | undefined
    let retry: number | undefined
    let retryDelay = 1_000
    let changedDuringSync: Set<string> | undefined

    function mergeIncoming(messages: ChatMessage[]) {
      setIncoming((current) => {
        const next = new Map(current)
        for (const message of messages) {
          const previous = next.get(message.id)
          if (previous === null || previous?.edited_at && (!message.edited_at || previous.edited_at > message.edited_at)) continue
          next.set(message.id, previous?.is_read ? { ...message, is_read: true } : message)
        }
        return next
      })
    }

    async function catchUp(signal: AbortSignal) {
      try {
        const known = loadedMessages()
        const oldestId = known[0]?.id
        const changed = changedDuringSync = new Set<string>()
        const latest = await getLatestMessages(chat.id, signal)
        if (signal.aborted) return
        const snapshot = [...latest.items]
        let page = latest
        let first = page.items[0]?.id
        while (oldestId && page.has_more && first && first > oldestId) {
          page = await getMessagePage(chat.id, 'before', first, signal)
          if (signal.aborted) return
          snapshot.push(...page.items)
          first = page.items[0]?.id
        }
        const found = new Set(snapshot.map(({ id }) => id))
        setIncoming((current) => {
          const next = new Map(current)
          for (const message of known) {
            if (!changed.has(message.id) && !found.has(message.id)) next.set(message.id, null)
          }
          for (const message of snapshot) {
            if (!changed.has(message.id)) next.set(message.id, message)
          }
          return next
        })
        do {
          page = await getMessagePage(chat.id, 'after', syncedThrough.current, signal)
          if (signal.aborted) return
          const lastMessage = page.items.at(-1)
          if (!lastMessage) break
          syncedThrough.current = lastMessage.id
          mergeIncoming(page.items)
        } while (page.has_more)
        retryDelay = 1_000
        setSyncCount((count) => count + 1)
      } catch {
        if (signal.aborted) return
        retry = window.setTimeout(() => { void catchUp(signal) }, retryDelay)
        retryDelay = Math.min(retryDelay * 2, 10_000)
      } finally {
        if (!signal.aborted) changedDuringSync = undefined
      }
    }

    const unsubscribe = socket.subscribe((event) => {
      if (event) {
        if (event.type === 'message.deleted') {
          if (event.chatId !== chat.id) return
          changedDuringSync?.add(event.messageId)
          setIncoming((current) => new Map(current).set(event.messageId, null))
        } else if (event.message.chat_id === chat.id) {
          changedDuringSync?.add(event.message.id)
          const message = event.message
          if (event.type === 'message.created') mergeIncoming([message])
          else setEdits((current) => {
            if ((current.get(message.id)?.edited_at ?? '') > (message.edited_at ?? '')) return current
            return new Map(current).set(message.id, message)
          })
        }
        return
      }

      window.clearTimeout(retry)
      sync?.abort()
      sync = new AbortController()
      void catchUp(sync.signal)
    })

    const unsubscribeRead = socket.subscribeRead(({ chat_id, reader_id, through_id }) => {
      if (chat_id !== chat.id) return
      setReadThrough((current) => current[reader_id] >= through_id ? current : { ...current, [reader_id]: through_id })
    })

    return () => {
      unsubscribe()
      unsubscribeRead()
      sync?.abort()
      window.clearTimeout(retry)
    }
  }, [chat.id, socket])

  async function loadOlder() {
    const first = messages[0]
    if (!first || historyRequest.current) return

    const request = new AbortController()
    historyRequest.current = request
    setLoadingOlder(true)
    setHistoryError('')
    try {
      const page = await getMessagePage(chat.id, 'before', first.id, request.signal)
      if (request.signal.aborted) return

      const row = historyRef.current?.querySelector<HTMLElement>('.message-row[data-message-id]')
      if (row?.dataset.messageId) scrollAnchor.current = { id: row.dataset.messageId, top: row.getBoundingClientRect().top }
      setOlder((current) => ({ items: [...page.items, ...(current?.items ?? [])], has_more: page.has_more }))
    } catch {
      if (!request.signal.aborted) setHistoryError('Не удалось загрузить предыдущие сообщения.')
    } finally {
      historyRequest.current = null
      if (!request.signal.aborted) setLoadingOlder(false)
    }
  }

  const sendBlocked = sending || (!attachment && (realtimeUnavailable || !draft.text.trim()))

  function dropFromOutbox(clientId: string) {
    setOutbox((current) => {
      const message = current.get(clientId)
      if (!message) return current
      if (message.localFile) URL.revokeObjectURL(message.localFile)
      const next = new Map(current)
      next.delete(clientId)
      return next
    })
  }

  async function sendMessage() {
    const current = draftRef.current
    const text = current.text.trim()
    if (sendBlocked || !userId) return
    const sent = attachment
    const answer = replyTo
    const quote = answer && (answer.text || (answer.attachment?.media_type.startsWith('image/') ? 'Фото' : answer.attachment?.name) || '').slice(0, 200)
    const reply = answer ? { r: quote } : {}
    const clientId = current.clientId ?? crypto.randomUUID()

    // The message shows at once with a circle for "on its way", and the field empties, as in Telegram.
    setOutbox((previous) => new Map(previous).set(clientId, {
      id: `~${clientId}`,
      chat_id: chat.id,
      sender_id: userId,
      client_id: clientId,
      text,
      created_at: new Date().toISOString(),
      is_read: false,
      pending: true,
      localFile: sent?.preview ? URL.createObjectURL(sent.file) : undefined,
      attachment: sent && { name: sent.file.name, media_type: sent.file.type, size: sent.file.size },
      reply: answer && {
        id: answer.id,
        sender_id: answer.sender_id,
        text: quote ?? '',
        kind: answer.attachment ? (answer.attachment.media_type.startsWith('image/') ? 'photo' : 'file') : 'text',
      },
    }))
    draftRef.current = { text: '' }
    setDraft(draftRef.current)
    writeChatDraft(userId, chat.id, { text: '' })
    setAttachment(undefined)
    setReplyTo(undefined)
    setSendError('')
    inputRef.current?.focus()
    if (sent) setSending(true)
    try {
      if (sent) {
        const { file } = sent
        // An encrypted file has its own key; the key, the name and the caption go in the message cipher.
        const sealed = await chatEncrypted(chat.id) ? await encryptFile(file) : undefined
        const content = { t: text, ...reply, ...(sealed && { f: { n: file.name, k: sealed.key, i: sealed.iv } }) }
        const message = await withCipher(chat.id, content, (e2e) => e2e && sealed
          ? sendAttachment(chat.id, sealed.blob, '', clientId, answer?.id, { e2e, mediaType: file.type })
          : sendAttachment(chat.id, file, text, clientId, answer?.id))
        setIncoming((previous) => previous.has(message.id) ? previous : new Map(previous).set(message.id, message))
      } else {
        await withCipher(chat.id, { t: text, ...reply }, (e2e) => socket.sendMessage(chat.id, text, clientId, answer?.id, e2e))
      }
    } catch (error) {
      dropFromOutbox(clientId)
      // What was being sent goes back into the field, unless something new is being typed there.
      if (!draftRef.current.text) {
        updateDraft({ text: current.text, clientId })
        setReplyTo(answer)
        if (sent) setAttachment({ file: sent.file, preview: sent.preview && URL.createObjectURL(sent.file) })
      }
      setSendError(error instanceof Error ? error.message : 'Не удалось отправить сообщение.')
    } finally {
      if (sent) setSending(false)
    }
  }

  function updateDraft(next: ChatDraft) {
    draftRef.current = next
    setDraft(next)
    writeChatDraft(userId, chat.id, attachment ? { text: next.text } : next)
  }

  function selectAttachment(file: File | undefined) {
    if (file && file.size > attachmentLimit) {
      setSendError('Размер вложения превышает 10 МБ.')
      return
    }
    const preview = file && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      ? URL.createObjectURL(file)
      : undefined
    setAttachment(file ? { file, preview } : undefined)
    updateDraft({ text: draftRef.current.text })
    setSendError('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendMessage()
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape' && replyTo) {
      event.preventDefault()
      setReplyTo(undefined)
      return
    }
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return

    event.preventDefault()
    if (!sendBlocked) event.currentTarget.form?.requestSubmit()
  }

  return (
    <section className="conversation mx-auto w-full" aria-labelledby="conversation-title">
      <header ref={headerRef} className="conversation__header">
        <Glass variant="regular" className="conversation__header-glass flex items-center gap-3">
          <Link to="/messenger" className="conversation__back" aria-label="К списку чатов">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5m7 7-7-7 7-7" />
            </svg>
          </Link>
          <button
            className="conversation__peer"
            type="button"
            aria-haspopup="dialog"
            aria-label={chat.type === 'group' ? 'О группе' : 'Открыть профиль'}
            onClick={() => (chat.type === 'group' ? setInfoOpen(true) : chat.peer && setProfileOf(chat.peer))}
          >
            <ChatAvatar className="conversation__icon" name={chat.title} src={chat.peer?.avatar_url} group={chat.type === 'group'} />
            <hgroup className="min-w-0">
              <h1 id="conversation-title" className="m-0 truncate text-base font-semibold">{chat.title}</h1>
              <ConversationDetails
                typing={typingLabel}
                direct={chat.type === 'direct'}
                online={peerStatus.online}
                lastSeen={peerStatus.lastSeen}
                memberCount={chat.members.length}
                onlineCount={onlineIds.size}
              />
            </hgroup>
          </button>
          {chat.type === 'group' && (
            <Button className="conversation__info ms-auto" size="sm" aria-label="О группе" title="О группе" icon={<UsersRound aria-hidden="true" />} onClick={() => setInfoOpen(true)} />
          )}
        </Glass>
      </header>

      <div ref={historyRef} className="conversation__history" role="log" aria-label="Сообщения" tabIndex={0} onScroll={(event) => {
        const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
        followingLatest.current = scrollHeight - scrollTop - clientHeight <= 40
        setAtBottom(followingLatest.current)
      }}>
        {hasOlder && (
          <button className="conversation__older" type="button" disabled={loadingOlder} onClick={() => void loadOlder()}>
            {loadingOlder ? 'Загрузка…' : 'Предыдущие сообщения'}
          </button>
        )}
        {historyError && <p className="conversation__feedback" role="alert">{historyError}</p>}
        {messages.length === 0 && <p className="conversation__feedback">Напишите первое сообщение.</p>}
        {decrypting && <div className="conversation__decrypting" role="status" aria-label="Расшифровываем сообщения"><BubblesSkeleton /></div>}
        {!decrypting && <MessageList
          messages={messages}
          unreadDivider={unreadDivider}
          peerReadThrough={chat.peer ? readThrough[chat.peer.id] : undefined}
          members={members}
          group={chat.type === 'group'}
          userId={userId}
          onlineIds={onlineIds}
          handlers={messageHandlers}
        />}
      </div>

      <div ref={footerRef} className="conversation__footer">
        {sendError && (
          <div className="conversation__feedback conversation__send-error">
            <span role="alert">{sendError}</span>
            <button type="button" disabled={sendBlocked} onClick={() => void sendMessage()}>Повторить</button>
          </div>
        )}
        {replyTo && (
          <div className="conversation__reply-bar flex items-center gap-2">
            <CornerUpLeft size={18} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <strong className="block truncate">{replyAuthor(replyTo.sender_id)}</strong>
              <span className="block truncate">{replyTo.text || (replyTo.attachment?.media_type.startsWith('image/') ? 'Фото' : replyTo.attachment?.name)}</span>
            </span>
            <button type="button" className="conversation__attachment-remove grid shrink-0 place-items-center" aria-label="Отменить ответ" onClick={() => setReplyTo(undefined)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        {attachment && (
          <div className="conversation__attachment-preview flex items-center gap-2">
            {attachment.preview
              ? <img src={attachment.preview} alt="" />
              : <FileText size={20} className="shrink-0" aria-hidden="true" />}
            <span className="min-w-0 flex-1 truncate">{attachment.file.name}</span>
            <button type="button" className="conversation__attachment-remove grid shrink-0 place-items-center" aria-label="Убрать вложение" disabled={sending} onClick={() => selectAttachment(undefined)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        <form className="conversation__composer flex items-end" aria-busy={sending} onSubmit={handleSubmit}>
          <Glass variant="regular" className="conversation__bar">
            {chat.type === 'direct' && (
              <>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={(event) => {
                  selectAttachment(event.currentTarget.files?.[0])
                  event.currentTarget.value = ''
                }} />
                <button type="button" className="conversation__attach grid shrink-0 place-items-center" aria-label="Прикрепить фото или PDF" disabled={sending} onClick={() => fileInputRef.current?.click()}>
                  <Paperclip size={21} aria-hidden="true" />
                </button>
              </>
            )}
            <textarea
              ref={inputRef}
              className="conversation__input min-w-0 flex-1"
              name="text"
              maxLength={messageLimit}
              aria-label="Сообщение"
              placeholder={encrypted ? 'Зашифрованное сообщение…' : 'Написать сообщение…'}
              rows={1}
              readOnly={sending && Boolean(attachment)}
              value={draft.text}
              onChange={(event) => {
                const text = event.currentTarget.value
                const clientId = draftRef.current.text.trim() === text.trim() ? draftRef.current.clientId : undefined
                updateDraft({ text, clientId })
                if (!clientId) setSendError('')
                // Tell the others while the keys move, at most every three seconds.
                if (text.trim() && Date.now() - lastTypingSent.current > 3_000) {
                  lastTypingSent.current = Date.now()
                  socket.sendTyping(chat.id)
                }
              }}
              onKeyDown={handleComposerKey}
            />
            <button
              className="conversation__send grid shrink-0 place-items-center"
              type="submit"
              disabled={sendBlocked}
              aria-label="Отправить сообщение"
            >
              <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5m-6 6 6-6 6 6" />
              </svg>
            </button>
          </Glass>
        </form>
      </div>
      {action && <MessageActions key={action.id} message={action} own={action.sender_id === userId} socket={socket} onClose={closeActions} onReply={() => startReply(action)} />}
      {photo && <PhotoViewer photo={photo} onClose={() => setPhoto(undefined)} />}
      {infoOpen && chat.type === 'group' && <GroupInfo chat={chat} onlineIds={onlineIds} onClose={() => setInfoOpen(false)} />}
      {profileOf && (chat.type === 'direct' && profileOf.id === chat.peer?.id ? (
        <LiveProfileSheet person={profileOf} online={peerStatus.online} lastSeen={peerStatus.lastSeen} chatId={chat.id} onClose={() => setProfileOf(undefined)} />
      ) : (
        <LiveProfileSheet
          person={profileOf}
          online={chat.members.find(({ user_id }) => user_id === profileOf.id)?.is_online === true}
          lastSeen={profileOf.last_seen_at}
          onClose={() => setProfileOf(undefined)}
        />
      ))}
    </section>
  )
}
