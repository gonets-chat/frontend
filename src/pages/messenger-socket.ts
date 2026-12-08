import { requestSessionRefresh } from '../app/session'
import { KeysChangedError } from '../app/e2e'
import type { E2EPayload } from '../app/e2e'
import type { ChatMessage } from './messenger-api'

export type MessageEventData =
  | { type: 'message.created' | 'message.updated'; message: ChatMessage }
  | { type: 'message.deleted'; chatId: string; messageId: string }
type Listener = (event: MessageEventData | null) => void
export type ChatRead = { chat_id: string; through_id: string; reader_id: string }
type ReadListener = (read: ChatRead) => void
type Presence = { user_id: string; is_online: boolean; last_seen_at?: string | null }
export type Typing = { chat_id: string; user_id: string }
type TypingListener = (typing: Typing) => void
type ChatChangedListener = (chatId: string) => void
type PresenceListener = (presence: Presence | null) => void
export type MessengerSocket = ReturnType<typeof createMessengerSocket>
export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'limited' | 'stopped'
type PendingSend = { pong: number; resolve: () => void; reject: (error: Error) => void }

const heartbeatInterval = 25_000
const responseTimeout = 12_000
const sendInterrupted = 'Связь прервалась. Попробуйте ещё раз после восстановления соединения.'
const reconnecting = 'Соединение восстанавливается.'

function decodeEvent(frame: string): { type?: string; data?: Record<string, unknown> } | undefined {
  try {
    const event = JSON.parse(frame)
    return event && typeof event === 'object' ? event : undefined
  } catch {
    return undefined
  }
}

function isChatMessage(value: unknown): value is ChatMessage {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'string' &&
    'chat_id' in value && typeof value.chat_id === 'string' &&
    'sender_id' in value && typeof value.sender_id === 'string' &&
    'text' in value && typeof value.text === 'string' &&
    'created_at' in value && typeof value.created_at === 'string' && Number.isFinite(Date.parse(value.created_at)) &&
    'is_read' in value && typeof value.is_read === 'boolean'
}

export function createMessengerSocket() {
  const listeners = new Set<Listener>()
  const statusListeners = new Set<() => void>()
  let status: ConnectionStatus = 'connecting'
  const readListeners = new Set<ReadListener>()
  const presenceListeners = new Set<PresenceListener>()
  const typingListeners = new Set<TypingListener>()
  const chatChangedListeners = new Set<ChatChangedListener>()
  let socket: WebSocket | undefined
  let send: ((type: string, data: Record<string, unknown>) => Promise<void>) | undefined
  let ready = false

  function setStatus(next: ConnectionStatus) {
    if (status === next) return
    status = next
    statusListeners.forEach((listener) => listener())
  }

  function start(onSessionExpired: () => void) {
    const lifetime = new AbortController()
    let reconnectTimer: number | undefined
    let retryDelay = 1_000
    let triedRefresh = false
    setStatus('connecting')
    let stopConnection: (() => void) | undefined

    function scheduleReconnect() {
      if (lifetime.signal.aborted) return
      setStatus('reconnecting')
      window.clearTimeout(reconnectTimer)
      reconnectTimer = window.setTimeout(connect, retryDelay)
      retryDelay = Math.min(retryDelay * 2, 30_000)
    }

    function connect() {
      if (lifetime.signal.aborted || socket) return
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const connection = new WebSocket(`${protocol}//${window.location.host}/ws`)
      socket = connection
      let pings = 0
      let pongs = 0
      let pending: PendingSend | undefined
      let queue = Promise.resolve()
      let heartbeat: number | undefined
      let deadline: number | undefined

      function expectResponse() {
        deadline ??= window.setTimeout(() => connection.close(4000, 'Response timeout'), responseTimeout)
      }

      function ping() {
        connection.send('ping')
        pings += 1
        expectResponse()
      }

      function reset() {
        ready = false
        send = undefined
        socket = undefined
        window.clearInterval(heartbeat)
        window.clearTimeout(deadline)
        pending?.reject(new Error(sendInterrupted))
        pending = undefined
      }

      stopConnection = () => {
        reset()
        connection.close()
      }
      expectResponse()

      connection.onopen = () => {
        if (socket !== connection) return
        ping()
        heartbeat = window.setInterval(() => {
          if (connection.readyState === WebSocket.OPEN && pings === pongs) ping()
        }, heartbeatInterval)
      }

      connection.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (socket !== connection || typeof data !== 'string') return
        if (data === 'pong') {
          pongs += 1
          if (pings === pongs) {
            window.clearTimeout(deadline)
            deadline = undefined
          }
          if (pending?.pong === pongs) {
            pending.resolve()
            pending = undefined
          }
          if (!ready) {
            ready = true
            retryDelay = 1_000
            triedRefresh = false
            setStatus('connected')
            listeners.forEach((listener) => listener(null))
            presenceListeners.forEach((listener) => listener(null))
          }
          return
        }

        const event = decodeEvent(data)
        if (event?.type === 'command.error' && pending) {
          const message = event.data?.message
          const text = typeof message === 'string' ? message : 'Не удалось выполнить действие.'
          // The chat's members changed: the sender encrypts again with fresh keys.
          pending.reject(event.data?.code === 'keys_changed' ? new KeysChangedError(text) : new Error(text))
          pending = undefined
        }
        const message = event?.data?.message
        if ((event?.type === 'message.created' || event?.type === 'message.updated') && isChatMessage(message)) {
          const change: MessageEventData = { type: event.type, message }
          listeners.forEach((listener) => listener(change))
        }
        if (event?.type === 'message.deleted') {
          const { chat_id, message_id } = event.data ?? {}
          if (typeof chat_id === 'string' && typeof message_id === 'string') {
            listeners.forEach((listener) => listener({ type: 'message.deleted', chatId: chat_id, messageId: message_id }))
          }
        }
        if (event?.type === 'chat.read') {
          const { chat_id, through_id, reader_id } = event.data ?? {}
          if (typeof chat_id === 'string' && typeof through_id === 'string' && typeof reader_id === 'string') {
            readListeners.forEach((listener) => listener({ chat_id, through_id, reader_id }))
          }
        }
        if (event?.type === 'presence.updated') {
          const { user_id, is_online, last_seen_at } = event.data ?? {}
          if (typeof user_id === 'string' && typeof is_online === 'boolean') {
            const lastSeen = typeof last_seen_at === 'string' ? last_seen_at : null
            presenceListeners.forEach((listener) => listener({ user_id, is_online, last_seen_at: lastSeen }))
          }
        }
        if (event?.type === 'chat.changed') {
          const { chat_id } = event.data ?? {}
          if (typeof chat_id === 'string') chatChangedListeners.forEach((listener) => listener(chat_id))
        }
        if (event?.type === 'chat.typing') {
          const { chat_id, user_id } = event.data ?? {}
          if (typeof chat_id === 'string' && typeof user_id === 'string') {
            typingListeners.forEach((listener) => listener({ chat_id, user_id }))
          }
        }
      }

      connection.onclose = async ({ code }) => {
        if (socket !== connection) return
        reset()
        stopConnection = undefined
        if (code === 1013) {
          setStatus('limited')
          return
        }
        if ([1000, 1003, 1008, 1009].includes(code)) {
          setStatus('stopped')
          return
        }
        if (code === 4401) {
          setStatus('reconnecting')
          const response = await requestSessionRefresh(lifetime.signal).catch(() => undefined)
          if (lifetime.signal.aborted) return
          if (response && [400, 401, 403].includes(response.status)) {
            setStatus('stopped')
            onSessionExpired()
            return
          }
          if (response?.ok && !triedRefresh) {
            triedRefresh = true
            connect()
            return
          }
        }
        scheduleReconnect()
      }

      send = (type, data) => {
        if (socket !== connection || !ready || connection.readyState !== WebSocket.OPEN) return Promise.reject(new Error(reconnecting))

        const command = queue.then(() => new Promise<void>((resolve, reject) => {
          if (socket !== connection || connection.readyState !== WebSocket.OPEN) {
            reject(new Error(sendInterrupted))
            return
          }

          // Commands run in order. The next ping responds after the command has finished.
          pending = { pong: pings + 1, resolve, reject }
          try {
            connection.send(JSON.stringify({ type, data }))
            ping()
          } catch {
            pending = undefined
            reject(new Error(sendInterrupted))
            connection.close()
          }
        }))
        queue = command.catch(() => undefined)
        return command
      }
    }

    connect()
    return () => {
      lifetime.abort()
      window.clearTimeout(reconnectTimer)
      stopConnection?.()
    }
  }

  return {
    start,
    getStatus: () => status,
    subscribeStatus(listener: () => void) {
      statusListeners.add(listener)
      return () => { statusListeners.delete(listener) }
    },
    subscribe(listener: Listener) {
      listeners.add(listener)
      if (ready) listener(null)
      return () => { listeners.delete(listener) }
    },
    subscribePresence(listener: PresenceListener) {
      presenceListeners.add(listener)
      if (ready) listener(null)
      return () => { presenceListeners.delete(listener) }
    },
    /** A group's members or title changed, or you were removed from it. */
    subscribeChatChanged(listener: ChatChangedListener) {
      chatChangedListeners.add(listener)
      return () => { chatChangedListeners.delete(listener) }
    },
    subscribeTyping(listener: TypingListener) {
      typingListeners.add(listener)
      return () => { typingListeners.delete(listener) }
    },
    /** Tells the other members this person is typing; a missed one is harmless, so errors are dropped. */
    sendTyping(chatId: string) {
      void send?.('chat.typing', { chat_id: chatId }).catch(() => undefined)
    },
    subscribeRead(listener: ReadListener) {
      readListeners.add(listener)
      return () => { readListeners.delete(listener) }
    },
    /** With `e2e`, the message goes encrypted and `text` is left out. */
    sendMessage(chatId: string, text: string, clientId: string, replyToId?: string, e2e?: E2EPayload | null) {
      const content = e2e ? { e2e } : { text }
      return send?.('message.send', { chat_id: chatId, ...content, client_id: clientId, ...(replyToId && { reply_to_id: replyToId }) }) ?? Promise.reject(new Error(reconnecting))
    },
    editMessage(messageId: string, text: string, e2e?: E2EPayload | null) {
      return send?.('message.update', { message_id: messageId, ...(e2e ? { e2e } : { text }) }) ?? Promise.reject(new Error(reconnecting))
    },
    deleteMessage(messageId: string) {
      return send?.('message.delete', { message_id: messageId }) ?? Promise.reject(new Error(reconnecting))
    },
    markRead(chatId: string, throughId: string) {
      return send?.('chat.read', { chat_id: chatId, through_id: throughId }) ?? Promise.reject(new Error(reconnecting))
    },
  }
}
