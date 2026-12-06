import { ChatAvatar } from '../components/ui/chat-avatar'
import { clearCache } from '../app/loader-cache'
import { CornerUpLeft, FileText, Paperclip, UsersRound, X } from 'lucide-react'
import { Fragment, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, PointerEvent } from 'react'
import { Link, useLoaderData, useOutletContext, useRevalidator } from 'react-router'
import { Button, Glass } from 'glisse'
import { PhotoViewer } from '../components/ui/photo-viewer'
import type { Photo } from '../components/ui/photo-viewer'
import { ReadReceipt } from '../components/ui/read-receipt'
import { readChatDraft, writeChatDraft } from './chat-drafts'
import type { ChatDraft } from './chat-drafts'
import { GroupInfo } from './GroupInfo'
import { ProfileSheet } from './ProfileSheet'
import { MessageActions } from './MessageActions'
import { presenceLabel } from './last-seen'
import { attachmentLimit, attachmentPath, getChatPresence, getLatestMessages, getMessagePage, messageLimit, messageTime, personName, sendAttachment } from './messenger-api'
import type { ChatMessage, loadConversation, MessagePage, Person } from './messenger-api'
import type { MessengerState } from './ChatListPage'
import { useTyping } from './use-typing'

const messageGroupInterval = 5 * 60 * 1_000

function canGroupMessages(
  previous: ChatMessage | undefined,
  next: ChatMessage | undefined,
  unreadDivider?: string,
) {
  return Boolean(previous && next &&
    previous.sender_id === next.sender_id &&
    next.id !== unreadDivider &&
    Math.abs(Date.parse(next.created_at) - Date.parse(previous.created_at)) <= messageGroupInterval)
}

function participantsWord(count: number) {
  const last = count % 10
  if (count % 100 >= 11 && count % 100 <= 14) return 'участников'
  return last === 1 ? 'участник' : last >= 2 && last <= 4 ? 'участника' : 'участников'
}

function isPhoto(message: ChatMessage) {
  return Boolean(message.attachment?.media_type.startsWith('image/'))
}

/** Index runs of grouped messages; a run of three or more is drawn as one bubble. Photos stand alone. */
function messageRuns(messages: ChatMessage[], unreadDivider?: string) {
  const runs: number[][] = []
  messages.forEach((message, index) => {
    const previous = messages[index - 1]
    const run = runs.at(-1)
    if (run && previous && !isPhoto(previous) && !isPhoto(message) && canGroupMessages(previous, message, unreadDivider)) run.push(index)
    else runs.push([index])
  })
  return runs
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
  const [action, setAction] = useState<ChatMessage>()
  const [photo, setPhoto] = useState<Photo>()
  const actionTrigger = useRef<HTMLButtonElement | null>(null)
  const touchPress = useRef<{ timer: number; x: number; y: number } | undefined>(undefined)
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
  const members = new Map(chat.members.map((member) => [member.user_id, member.user]))
  const typing = useTyping(socket)
  const [replyTo, setReplyTo] = useState<ChatMessage>()
  const [infoOpen, setInfoOpen] = useState(false)
  // Whose profile window is open: the person in a direct chat, or a member of a group.
  const [profileOf, setProfileOf] = useState<Person>()
  const revalidator = useRevalidator()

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
  const [now, setNow] = useState(() => new Date())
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
    // "N мин. назад" goes stale, so the label is refreshed now and then.
    const clock = window.setInterval(() => setNow(new Date()), 30_000)
    return () => {
      unsubscribe()
      controller.abort()
      window.clearInterval(clock)
    }
  }, [socket, peerId])

  const typingNames = [...(typing.get(chat.id)?.keys() ?? [])].filter((id) => id !== userId)
  const details = typingNames.length
    ? chat.type === 'direct'
      ? 'печатает…'
      : typingNames.length === 1
        ? `${members.get(typingNames[0]!)?.first_name ?? 'Участник'} печатает…`
        : `${typingNames.length} печатают…`
    : chat.type === 'direct'
      ? presenceLabel(peerStatus.online, peerStatus.lastSeen, now)
      : `${chat.members.length} ${participantsWord(chat.members.length)}`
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
  const messages = [...messagesById.values()].sort((a, b) => a.id.localeCompare(b.id))
  const lastId = messages.at(-1)?.id
  const hasOlder = older?.has_more ?? history.has_more
  const ownReadThrough = userId ? readThrough[userId] : undefined
  // A group is read per person, not per message: the latest message from others counts as the mark.
  const unread = !userId ? undefined : chat.type === 'group'
    ? messages.findLast((message) => message.sender_id !== userId && message.id > (ownReadThrough ?? ''))?.id
    : messages.findLast((message) =>
      message.sender_id !== userId && !message.is_read && message.id > (ownReadThrough ?? ''),
    )?.id ?? (!ownReadThrough && chat.unread_count ? lastId : undefined)
  const receivedDraft = userId && draft.clientId && messages.some((message) =>
    message.sender_id === userId && message.client_id === draft.clientId,
  )
  const loadedMessages = useEffectEvent(() => messages)

  function cancelTouchPress() {
    window.clearTimeout(touchPress.current?.timer)
    touchPress.current = undefined
  }

  function startReply(message: ChatMessage) {
    setReplyTo(message)
    inputRef.current?.focus()
  }

  /** Scrolls to the quoted message and lights it up for a moment. */
  function jumpTo(messageId: string) {
    const row = historyRef.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(messageId)}"]`)
    if (!row) return
    row.scrollIntoView({ block: 'center', behavior: 'smooth' })
    row.dataset.flash = ''
    window.setTimeout(() => delete row.dataset.flash, 1_500)
  }

  function replyAuthor(senderId: string) {
    if (senderId === userId) return 'Вы'
    const person = members.get(senderId)
    return person ? personName(person) : 'Участник'
  }

  function openActions(message: ChatMessage, row: HTMLElement) {
    cancelTouchPress()
    actionTrigger.current = row.querySelector<HTMLButtonElement>('.message-row__actions')
    setAction(message)
  }

  function startTouchPress(event: PointerEvent<HTMLLIElement>, message: ChatMessage) {
    if (event.pointerType !== 'touch' || !event.isPrimary || (event.target instanceof Element && event.target.closest('a, button'))) return
    const { clientX: x, clientY: y, currentTarget } = event
    cancelTouchPress()
    touchPress.current = { x, y, timer: window.setTimeout(() => openActions(message, currentTarget), 550) }
  }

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
  }, [lastId])

  useLayoutEffect(() => {
    const region = historyRef.current
    const anchor = scrollAnchor.current
    // Found again by id: older messages can move the row into a merged bubble, which remounts it.
    const row = anchor && region?.querySelector(`[data-message-id="${CSS.escape(anchor.id)}"]`)
    if (region && anchor && row) region.scrollTop += row.getBoundingClientRect().top - anchor.top
    scrollAnchor.current = null
  }, [older])

  useEffect(() => () => {
    historyRequest.current?.abort()
    window.clearTimeout(touchPress.current?.timer)
  }, [])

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

  async function sendMessage() {
    const current = draftRef.current
    const text = current.text.trim()
    if (sendBlocked) return

    const clientId = current.clientId ?? crypto.randomUUID()
    updateDraft({ ...current, clientId })
    inputRef.current?.focus()
    setSending(true)
    setSendError('')
    try {
      if (attachment) {
        const message = await sendAttachment(chat.id, attachment.file, text, clientId, replyTo?.id)
        setIncoming((previous) => previous.has(message.id) ? previous : new Map(previous).set(message.id, message))
      } else {
        await socket.sendMessage(chat.id, text, clientId, replyTo?.id)
      }
      clearSentDraft(clientId)
      setReplyTo(undefined)
    } catch (error) {
      if (draftRef.current.clientId === clientId) setSendError(error instanceof Error ? error.message : 'Не удалось отправить сообщение.')
    } finally {
      setSending(false)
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
              <p className="conversation__details m-0" data-typing={typingNames.length > 0 || undefined} data-online={chat.type === 'direct' && peerStatus.online || undefined} aria-live="polite">{details}</p>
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
        <ol className="conversation__messages m-0 flex list-none flex-col p-0" role="list">
          {messageRuns(messages, unreadDivider).map((run) => {
            const first = messages[run[0]]
            const renderMessage = (index: number) => {
            const message = messages[index]
            const outgoing = message.sender_id === userId
            const joinedBefore = canGroupMessages(messages[index - 1], message, unreadDivider)
            const joinedAfter = canGroupMessages(message, messages[index + 1], unreadDivider)
            const showAuthor = chat.type === 'group' && !outgoing && !joinedBefore
            const peerReadThrough = chat.peer ? readThrough[chat.peer.id] : undefined
            const read = message.is_read || !!peerReadThrough && message.id <= peerReadThrough
            const member = members.get(message.sender_id)
            const author = member ? personName(member) : 'Участник'
            return (
                <li
                  key={message.id}
                  data-message-id={message.id}
                  className="message-row flex items-end"
                  data-direction={outgoing ? 'outgoing' : 'incoming'}
                  data-joined-before={joinedBefore || undefined}
                  data-joined-after={joinedAfter || undefined}
                  onContextMenu={(event) => {
                    if (event.target instanceof Element && event.target.closest('a')) return
                    event.preventDefault()
                    openActions(message, event.currentTarget)
                  }}
                  onPointerDown={(event) => startTouchPress(event, message)}
                  onPointerUp={cancelTouchPress}
                  onPointerCancel={cancelTouchPress}
                  onPointerLeave={cancelTouchPress}
                  onPointerMove={(event) => {
                    const press = touchPress.current
                    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelTouchPress()
                  }}
                >
                  {!outgoing && !joinedAfter && (
                    <button
                      className="message-row__avatar-button"
                      type="button"
                      tabIndex={-1}
                      aria-label={`Профиль: ${author}`}
                      onClick={() => member && setProfileOf(member)}
                    >
                      <ChatAvatar className="message-row__avatar" name={author} src={member?.avatar_url} />
                    </button>
                  )}
                  <div className="message-row__content min-w-0">
                    {showAuthor
                      ? <button className="message-row__author m-0 font-semibold wrap-anywhere" type="button" onClick={() => member && setProfileOf(member)}>{author}</button>
                      : <span className="sr-only">{outgoing ? 'Вы' : author}</span>}
                    <div
                      className="message-row__bubble flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
                      data-photo={message.attachment?.media_type.startsWith('image/') ? (message.text ? 'captioned' : 'only') : undefined}
                    >
                      {message.forwarded_from && <p className="message-row__forwarded m-0">Переслано от {message.forwarded_from}</p>}
                      {message.reply && (
                        <button className="message-row__quote" type="button" onClick={() => jumpTo(message.reply!.id)} aria-label={`Ответ на сообщение: ${replyAuthor(message.reply.sender_id)}`}>
                          <strong>{replyAuthor(message.reply.sender_id)}</strong>
                          <span>{message.reply.text || (message.reply.kind === 'photo' ? 'Фото' : 'Файл')}</span>
                        </button>
                      )}
                      {message.attachment && (message.attachment.media_type.startsWith('image/') ? (
                        <button
                          className="message-row__attachment message-row__photo"
                          type="button"
                          aria-label={`Открыть фото ${message.attachment.name}`}
                          onClick={(event) => setPhoto({ src: attachmentPath(message), alt: message.attachment?.name ?? '', opener: event.currentTarget })}
                        >
                          <img src={attachmentPath(message)} alt={message.attachment.name} onLoad={() => {
                            const region = historyRef.current
                            if (region && followingLatest.current) region.scrollTop = region.scrollHeight
                          }} />
                        </button>
                      ) : (
                        <a className="message-row__attachment" href={attachmentPath(message)} target="_blank" rel="noreferrer" aria-label={message.attachment.name}>
                          <span className="flex items-center gap-2 wrap-anywhere">
                            <FileText size={22} className="shrink-0" aria-hidden="true" />
                            {message.attachment.name}
                          </span>
                        </a>
                      ))}
                      {message.text && <p className="m-0 min-w-0 wrap-anywhere whitespace-pre-wrap">{message.text}</p>}
                      <span className="message-row__meta ms-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap tabular-nums">
                        {message.edited_at && <span>Изменено</span>}
                        <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
                        {outgoing && <ReadReceipt className="message-row__receipt" read={read} />}
                      </span>
                    </div>
                  </div>
                  <button className="message-row__reply" type="button" aria-label="Ответить" title="Ответить" onClick={() => startReply(message)}>
                    <CornerUpLeft size={16} aria-hidden="true" />
                  </button>
                  <button className="message-row__actions" type="button" aria-haspopup="dialog" aria-label="Действия с сообщением" onClick={(event) => {
                    actionTrigger.current = event.currentTarget
                    setAction(message)
                  }}><span aria-hidden="true">⋯</span></button>
                </li>
            )
            }
            return (
              <Fragment key={first.id}>
                {first.id === unreadDivider && <li className="conversation__unread-divider">Непрочитанные сообщения</li>}
                {run.length >= 3 ? (
                  <li className="message-group" data-direction={first.sender_id === userId ? 'outgoing' : 'incoming'}>
                    <ol className="message-group__items m-0 list-none p-0" role="list">{run.map(renderMessage)}</ol>
                  </li>
                ) : run.map(renderMessage)}
              </Fragment>
            )
          })}
        </ol>
      </div>

      <div ref={footerRef} className="conversation__footer">
        {sending && <p className="conversation__feedback" role="status">Отправляется…</p>}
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
              placeholder="Написать сообщение…"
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
      {infoOpen && chat.type === 'group' && <GroupInfo chat={chat} onClose={() => setInfoOpen(false)} />}
      {profileOf && (chat.type === 'direct' && profileOf.id === chat.peer?.id ? (
        <ProfileSheet person={profileOf} status={presenceLabel(peerStatus.online, peerStatus.lastSeen, now)} online={peerStatus.online} chatId={chat.id} onClose={() => setProfileOf(undefined)} />
      ) : (
        <ProfileSheet
          person={profileOf}
          status={presenceLabel(chat.members.find(({ user_id }) => user_id === profileOf.id)?.is_online === true, profileOf.last_seen_at, now)}
          online={chat.members.find(({ user_id }) => user_id === profileOf.id)?.is_online === true}
          onClose={() => setProfileOf(undefined)}
        />
      ))}
    </section>
  )
}
