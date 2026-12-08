import { CornerUpLeft, FileText } from 'lucide-react'
import { Fragment, memo, useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { ChatAvatar } from '../components/ui/chat-avatar'
import type { Photo } from '../components/ui/photo-viewer'
import { ReadReceipt } from '../components/ui/read-receipt'
import { messageTime, personName } from './messenger-api'
import { useFileUrl, useShownMessage } from './secure-message'
import type { ChatMessage, Person } from './messenger-api'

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

/** A message keeps its row from the moment it's sent to when the server's copy replaces it. */
function rowKey(message: ChatMessage) {
  return message.client_id ? `c:${message.sender_id}:${message.client_id}` : message.id
}

function isPhoto(message: ChatMessage) {
  return Boolean(message.attachment?.media_type.startsWith('image/'))
}

/** Index runs of grouped messages. Each message keeps a bubble of its own, as in Telegram:
    the ones in a run sit close, with smaller corners on the sender's side. Photos stand alone. */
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

function replyAuthorName(senderId: string, userId: string | undefined, members: Map<string, Person>) {
  if (senderId === userId) return 'Вы'
  const person = members.get(senderId)
  return person ? personName(person) : 'Участник'
}

/** Callbacks from the conversation. The object must stay the same between renders:
    the list and its rows re-render only when their data changes. */
export interface MessageHandlers {
  /** Opens the actions menu; `trigger` gets the focus back when it closes. */
  openActions: (message: ChatMessage, trigger: HTMLButtonElement | null) => void
  reply: (message: ChatMessage) => void
  jumpTo: (messageId: string) => void
  openPhoto: (photo: Photo) => void
  openProfile: (person: Person) => void
  /** A photo got its size: the history may need to stay pinned to the bottom. */
  photoLoaded: () => void
}

interface MessageListProps {
  messages: ChatMessage[]
  unreadDivider: string | undefined
  /** The peer's read mark in a direct chat. */
  peerReadThrough: string | undefined
  members: Map<string, Person>
  group: boolean
  userId: string | undefined
  /** Members online now, for the dot on the senders' photos in a group. */
  onlineIds: Set<string>
  handlers: MessageHandlers
}

export const MessageList = memo(function MessageList({ messages, unreadDivider, peerReadThrough, members, group, userId, onlineIds, handlers }: MessageListProps) {
  const touchPress = useRef<{ timer: number; x: number; y: number } | undefined>(undefined)
  // A long touch opens the actions menu. One object for every render, so the rows can skip re-rendering.
  const [press] = useState<TouchPress>(() => {
    const cancel = () => {
      window.clearTimeout(touchPress.current?.timer)
      touchPress.current = undefined
    }
    return {
      cancel,
      start(event, message) {
        if (event.pointerType !== 'touch' || !event.isPrimary || (event.target instanceof Element && event.target.closest('a, button'))) return
        const { clientX: x, clientY: y, currentTarget } = event
        cancel()
        touchPress.current = {
          x,
          y,
          timer: window.setTimeout(() => {
            cancel()
            handlers.openActions(message, currentTarget.querySelector<HTMLButtonElement>('.message-row__actions'))
          }, 550),
        }
      },
      move(event) {
        const current = touchPress.current
        if (current && Math.hypot(event.clientX - current.x, event.clientY - current.y) > 10) cancel()
      },
    }
  })

  useEffect(() => () => window.clearTimeout(touchPress.current?.timer), [])

  return (
    <ol className="conversation__messages m-0 flex list-none flex-col p-0" role="list">
      {messageRuns(messages, unreadDivider).map((run) => {
        const first = messages[run[0]]
        return (
          <Fragment key={rowKey(first)}>
            {first.id === unreadDivider && <li className="conversation__unread-divider">Непрочитанные сообщения</li>}
            {run.map((index) => {
              const message = messages[index]
              const outgoing = message.sender_id === userId
              const joinedBefore = canGroupMessages(messages[index - 1], message, unreadDivider)
              return (
                <MessageRow
                  key={rowKey(message)}
                  message={message}
                  outgoing={outgoing}
                  joinedBefore={joinedBefore}
                  joinedAfter={canGroupMessages(message, messages[index + 1], unreadDivider)}
                  showAuthor={group && !outgoing && !joinedBefore}
                  read={message.is_read || !!peerReadThrough && message.id <= peerReadThrough}
                  member={members.get(message.sender_id)}
                  online={group && onlineIds.has(message.sender_id)}
                  replyAuthor={message.reply ? replyAuthorName(message.reply.sender_id, userId, members) : undefined}
                  press={press}
                  handlers={handlers}
                />
              )
            })}
          </Fragment>
        )
      })}
    </ol>
  )
})

interface TouchPress {
  start: (event: PointerEvent<HTMLLIElement>, message: ChatMessage) => void
  move: (event: PointerEvent<HTMLLIElement>) => void
  cancel: () => void
}

interface MessageRowProps {
  message: ChatMessage
  outgoing: boolean
  joinedBefore: boolean
  joinedAfter: boolean
  showAuthor: boolean
  read: boolean
  member: Person | undefined
  online: boolean
  replyAuthor: string | undefined
  press: TouchPress
  handlers: MessageHandlers
}

const lockedText = {
  pending: 'Расшифровываем…',
  locked: 'Зашифрованное сообщение. Введите пароль ключа, чтобы прочитать.',
  unreadable: 'Не удалось расшифровать: сообщение зашифровано для другого ключа.',
} as const

const MessageRow = memo(function MessageRow({ message: original, outgoing, joinedBefore, joinedAfter, showAuthor, read, member, online, replyAuthor, press, handlers }: MessageRowProps) {
  const message = useShownMessage(original)
  const fileUrl = useFileUrl(message)
  const author = member ? personName(member) : 'Участник'
  const openProfile = () => member && handlers.openProfile(member)

  return (
    <li
      data-message-id={message.id}
      className="message-row flex items-end"
      data-direction={outgoing ? 'outgoing' : 'incoming'}
      data-joined-before={joinedBefore || undefined}
      data-joined-after={joinedAfter || undefined}
      data-pending={message.pending || undefined}
      onContextMenu={(event) => {
        if (message.pending) return
        if (event.target instanceof Element && event.target.closest('a')) return
        event.preventDefault()
        press.cancel()
        handlers.openActions(message, event.currentTarget.querySelector<HTMLButtonElement>('.message-row__actions'))
      }}
      onPointerDown={(event) => { if (!message.pending) press.start(event, message) }}
      onPointerUp={press.cancel}
      onPointerCancel={press.cancel}
      onPointerLeave={press.cancel}
      onPointerMove={press.move}
    >
      {!outgoing && !joinedAfter && (
        <button
          className="message-row__avatar-button"
          type="button"
          tabIndex={-1}
          aria-label={`Профиль: ${author}`}
          onClick={openProfile}
        >
          <ChatAvatar className="message-row__avatar" name={author} src={member?.avatar_url} online={online} />
        </button>
      )}
      <div className="message-row__content min-w-0">
        {showAuthor
          ? <button className="message-row__author m-0 font-semibold wrap-anywhere" type="button" onClick={openProfile}>{author}</button>
          : <span className="sr-only">{outgoing ? 'Вы' : author}</span>}
        <div
          className="message-row__bubble flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
          data-photo={message.attachment?.media_type.startsWith('image/') ? (message.text ? 'captioned' : 'only') : undefined}
        >
          {message.forwarded_from && <p className="message-row__forwarded m-0">Переслано от {message.forwarded_from}</p>}
          {message.reply && (
            <button className="message-row__quote" type="button" onClick={() => handlers.jumpTo(message.reply!.id)} aria-label={`Ответ на сообщение: ${replyAuthor}`}>
              <strong>{replyAuthor}</strong>
              <span>{message.reply.text || (message.reply.kind === 'photo' ? 'Фото' : 'Файл')}</span>
            </button>
          )}
          {message.attachment && (message.attachment.media_type.startsWith('image/') ? (
            <button
              className="message-row__attachment message-row__photo"
              type="button"
              aria-label={`Открыть фото ${message.attachment.name}`}
              disabled={!fileUrl}
              onClick={(event: MouseEvent<HTMLButtonElement>) => fileUrl && handlers.openPhoto({ src: fileUrl, alt: message.attachment?.name ?? '', opener: event.currentTarget })}
            >
              {fileUrl ? <img src={fileUrl} alt={message.attachment.name} onLoad={handlers.photoLoaded} /> : <span className="message-row__photo-wait" aria-label="Фото загружается" />}
            </button>
          ) : (
            <a className="message-row__attachment" href={fileUrl} target="_blank" rel="noreferrer" download={message.e2e ? message.attachment.name : undefined} aria-label={message.attachment.name}>
              <span className="flex items-center gap-2 wrap-anywhere">
                <FileText size={22} className="shrink-0" aria-hidden="true" />
                {message.attachment.name}
              </span>
            </a>
          ))}
          {message.text && <p className="m-0 min-w-0 wrap-anywhere whitespace-pre-wrap">{message.text}</p>}
          {message.secure && message.secure !== 'open' && <p className="message-row__locked m-0 min-w-0">🔒 {lockedText[message.secure]}</p>}
          <span className="message-row__meta ms-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap tabular-nums">
            {message.edited_at && <span>Изменено</span>}
            <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
            {outgoing && (message.pending
              ? <span className="message-row__sending" role="img" aria-label="Отправляется" />
              : <ReadReceipt className="message-row__receipt" read={read} />)}
          </span>
        </div>
      </div>
      {/* On their way the buttons keep their place, hidden, so the bubble doesn't move when it arrives. */}
      <button className="message-row__reply" type="button" aria-label="Ответить" title="Ответить" disabled={message.pending} onClick={() => handlers.reply(message)}>
        <CornerUpLeft size={16} aria-hidden="true" />
      </button>
      <button className="message-row__actions" type="button" aria-haspopup="dialog" aria-label="Действия с сообщением" disabled={message.pending} onClick={(event) => handlers.openActions(message, event.currentTarget)}>
        <span aria-hidden="true">⋯</span>
      </button>
    </li>
  )
})
