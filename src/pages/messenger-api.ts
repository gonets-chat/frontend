import { redirect, replace } from 'react-router'
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router'
import { refreshSession } from '../app/session'
import { cached, clearCache } from '../app/loader-cache'
import { opening } from '../app/e2e'
import type { E2EPayload } from '../app/e2e'

export type Person = {
  id: string
  username: string
  first_name: string
  second_name: string
  avatar_url?: string | null
  last_seen_at?: string | null
  bio?: string | null
}

export type ChatMessage = {
  id: string
  chat_id: string
  sender_id: string
  text: string
  created_at: string
  updated_at?: string | null
  edited_at?: string | null
  is_read: boolean
  client_id?: string | null
  attachment?: { name: string; media_type: string; size: number } | null
  reply?: ReplyPreview | null
  forwarded_from?: string | null
  /** End-to-end cipher: then `text` is empty and the real content is inside. */
  e2e?: E2EPayload | null
  /** Set by readMessage on an encrypted message: whether it could be read here. */
  secure?: 'open' | 'pending' | 'locked' | 'unreadable'
  /** Key of an encrypted file, from inside the cipher. */
  fileKey?: { k: string; i: string }
  /** Shown at once while it is on its way; the server's copy replaces it. */
  pending?: boolean
  /** A blob link to the file being sent, for the message on its way. */
  localFile?: string
}

export type ReplyPreview = { id: string; sender_id: string; text: string; kind: 'text' | 'photo' | 'file' }

type Chat = {
  id: string
  type: 'direct' | 'group'
  title: string | null
  owner_id?: string
  members: { user_id: string; user: Person; is_online?: boolean; role?: 'owner' | 'admin' | 'member' }[]
  last_message: ChatMessage | null
  unread_count?: number
  current_user_id?: string | null
}

export type ChatSummary = Chat & { title: string; currentUserId: string | undefined; peer?: Person }
export type MessagePage = { items: ChatMessage[]; has_more: boolean }

export const messageLimit = 4_000
export const attachmentLimit = 10 * 1024 * 1024

export function attachmentPath(message: ChatMessage) {
  return `/chat/${encodeURIComponent(message.chat_id)}/messages/${encodeURIComponent(message.id)}/attachment`
}

/**
 * The message as it is shown: an encrypted one with its text, file name and quote decrypted,
 * or marked `secure` when that isn't possible yet. Plain messages come back as they are.
 */
export function readMessage(message: ChatMessage): ChatMessage {
  if (!message.e2e) return message
  const result = opening(message.id, message.e2e)
  if (result.state !== 'open') {
    return { ...message, text: '', secure: result.state, attachment: message.attachment && { ...message.attachment, name: 'Зашифрованный файл' } }
  }
  const { t, r, f } = result.content
  return {
    ...message,
    text: t,
    secure: 'open',
    fileKey: f && { k: f.k, i: f.i },
    attachment: message.attachment && { ...message.attachment, name: f?.n || message.attachment.name },
    reply: message.reply && { ...message.reply, text: r ?? message.reply.text },
  }
}

export function messagePreview(original: ChatMessage | null) {
  const message = original && readMessage(original)
  if (message?.secure && message.secure !== 'open') return '🔒 Зашифрованное сообщение'
  if (message?.text) return message.text
  if (!message?.attachment) return 'Сообщений пока нет'
  return message.attachment.media_type.startsWith('image/') ? 'Фото' : message.attachment.name
}

/** Photos or other files sent in a chat, newest last; `before` pages back. */
export function getChatMedia(chatId: string, kind: 'photo' | 'file', before?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ kind, limit: '60' })
  if (before) query.set('before', before)
  return apiRequest<MessagePage>(`/chat/${encodeURIComponent(chatId)}/media?${query}`, { signal })
}

export async function sendAttachment(chatId: string, file: File | Blob, text: string, clientId: string, replyToId?: string, secret?: { e2e: E2EPayload; mediaType: string }) {
  const body = new FormData()
  body.set('file', file)
  body.set('text', text)
  body.set('client_id', clientId)
  if (replyToId) body.set('reply_to_id', replyToId)
  if (secret) {
    body.set('e2e', JSON.stringify(secret.e2e))
    body.set('media_type', secret.mediaType)
  }
  try {
    return await apiRequest<ChatMessage>(`/chat/${encodeURIComponent(chatId)}/messages/attachment`, { method: 'POST', body })
  } catch (error) {
    if (error instanceof MessengerApiError) {
      if (error.status === 413) throw new Error('Размер вложения превышает 10 МБ.')
      if (error.status === 415) throw new Error('Выберите файл JPEG, PNG, WebP или PDF.')
    }
    throw new Error('Не удалось отправить вложение. Попробуйте ещё раз.')
  }
}

/** Sends a copy of a message into another chat, marked with who wrote it. */
export async function forwardMessage(chatId: string, messageId: string, e2e?: E2EPayload | null) {
  try {
    return await apiRequest<ChatMessage>(`/chat/${encodeURIComponent(chatId)}/messages/forward`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_id: messageId, client_id: crypto.randomUUID(), ...(e2e && { e2e }) }),
    })
  } catch (error) {
    if (error instanceof MessengerApiError && error.status === 409) throw error
    if (error instanceof MessengerApiError && error.status === 400) throw new Error('Фото можно отправлять только в личные чаты.')
    throw new Error('Не удалось переслать сообщение. Попробуйте ещё раз.')
  }
}

const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })

export function messageTime(date: string) {
  return timeFormat.format(new Date(date))
}

export function personName(person: Person) {
  return [person.first_name, person.second_name].filter(Boolean).join(' ') || person.username
}

export function normalizeSearch(value: string) {
  return value.trim().replace(/^@/, '').toLocaleLowerCase('ru-RU')
}

export class MessengerApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super('Не удалось загрузить данные мессенджера.')
    this.status = status
  }
}

async function fetchMessenger(path: string, init: RequestInit) {
  const request = () => fetch(path, { ...init, credentials: 'same-origin' })
  if (init.method && init.method !== 'GET') return request()

  for (const delay of [250, 750, 1_500]) {
    try {
      const response = await request()
      if (![502, 503, 504].includes(response.status)) return response
      void response.body?.cancel().catch(() => undefined)
    } catch (error) {
      if (init.signal?.aborted) throw error
    }

    await new Promise((resolve) => window.setTimeout(resolve, delay))
    init.signal?.throwIfAborted()
  }

  return request()
}

export async function apiRequest<T>(path: string, init: RequestInit) {
  let response = await fetchMessenger(path, init)
  if (response.status === 401 && await refreshSession(init.signal)) {
    response = await fetchMessenger(path, init)
  }
  if (!response.ok) throw new MessengerApiError(response.status)
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export function loadUsers({ request }: LoaderFunctionArgs) {
  return withSession(request, () => cached('users', request.signal, (signal) => apiRequest<Person[]>('/users', { signal })))
}

export async function withSession<T>(request: Request, run: () => Promise<T>) {
  try {
    return await run()
  } catch (error) {
    if (error instanceof MessengerApiError && error.status === 401) {
      const url = new URL(request.url)
      throw replace(`/login?${new URLSearchParams({ next: url.pathname + url.search })}`)
    }
    throw error
  }
}

export async function getChatSummaries(users: Person[], signal: AbortSignal) {
  const chats = await apiRequest<Chat[]>('/chat/all', { signal })
  return summarizeChats(chats, users)
}

function summarizeChats(chats: Chat[], users: Person[]) {
  // Older servers omitted the viewer ID. Their directory excludes this account.
  const others = new Set(users.map(({ id }) => id))
  return chats.map((chat): ChatSummary => {
    const currentUserId = chat.current_user_id ?? chat.members.find(({ user_id }) => !others.has(user_id))?.user_id
    const peer = chat.type === 'direct' ? chat.members.find(({ user_id }) => user_id !== currentUserId)?.user : undefined
    return {
      ...chat,
      currentUserId,
      peer,
      title: peer ? personName(peer) : chat.title || 'Чат',
    }
  })
}

async function chatSummaries(signal: AbortSignal) {
  const chats = await apiRequest<Chat[]>('/chat/all', { signal })
  const users = await apiRequest<Person[]>('/users', { signal })
  return { chats: summarizeChats(chats, users), users }
}

export function loadChats({ request }: LoaderFunctionArgs) {
  return withSession(request, () => cached('chats', request.signal, chatSummaries))
}

export async function getChatPresence(signal: AbortSignal) {
  const chats = await apiRequest<Chat[]>('/chat/all', { signal })
  return new Map(chats.flatMap((chat) => chat.members.map(({ user_id, is_online }) => [user_id, is_online === true] as const)))
}

export function loadConversation({ request, params }: LoaderFunctionArgs) {
  return withSession(request, async () => {
    const found = await cached(`chat:${params.chatId}`, request.signal, async (signal) => {
      const { chats } = await chatSummaries(signal)
      const chat = chats.find(({ id }) => id === params.chatId)
      return chat ? { chat, history: await getLatestMessages(chat.id, signal) } : null
    })
    if (!found) {
      clearCache(`chat:${params.chatId}`)
      throw replace('/messenger')
    }
    return found
  })
}

export function getMessagePage(chatId: string, direction: 'before' | 'after', cursor: string, signal: AbortSignal) {
  return apiRequest<MessagePage>(`/chat/${encodeURIComponent(chatId)}/messages?${new URLSearchParams({ [direction]: cursor })}`, { signal })
}

export function getLatestMessages(chatId: string, signal: AbortSignal) {
  return apiRequest<MessagePage>(`/chat/${encodeURIComponent(chatId)}/messages`, { signal })
}

export function createDirectChat({ request }: ActionFunctionArgs) {
  return withSession(request, async () => {
    const form = await request.formData()
    const userId = form.get('userId')
    if (typeof userId !== 'string' || !userId) return { error: 'Выберите собеседника.' }

    try {
      clearCache('chat')
      const chat = await apiRequest<Chat>('/chat/direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ received_id: userId }),
        signal: request.signal,
      })
      return redirect(`/messenger/${chat.id}`)
    } catch (error) {
      if (error instanceof MessengerApiError && error.status === 401) throw error
      return { error: 'Не удалось открыть чат. Попробуйте ещё раз.' }
    }
  })
}

