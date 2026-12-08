import { useEffect, useEffectEvent, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { apiRequest, messagePreview, personName } from '../pages/messenger-api'
import { openNow } from './e2e'
import type { ChatMessage, Person } from '../pages/messenger-api'
import type { MessengerSocket } from '../pages/messenger-socket'
import { getCurrentProfile } from '../pages/profile-api'
import { isChatMuted, playMessageSound, readPref, showNotification } from './notifications'

type ChatInfo = { id: string; type: 'direct' | 'group'; title: string | null; members: { user_id: string; user: Person }[] }

/** Who wrote and in what chat, for the notification's title. */
async function senderTitle(message: ChatMessage) {
  try {
    const chats = await apiRequest<ChatInfo[]>('/chat/all', {})
    const chat = chats.find(({ id }) => id === message.chat_id)
    const sender = chat?.members.find(({ user_id }) => user_id === message.sender_id)?.user
    const who = sender ? personName(sender) : 'Новое сообщение'
    return chat?.type === 'group' && chat.title ? `${chat.title}: ${who}` : who
  } catch {
    return 'Новое сообщение'
  }
}

/** A sound and a browser notification for each message from someone else, unless that chat is open
    and in front of the person. */
export function useMessageNotifications(socket: MessengerSocket) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const myId = useRef<string>(undefined)

  useEffect(() => {
    const controller = new AbortController()
    void getCurrentProfile(controller.signal).then((person) => { myId.current = person.id }).catch(() => undefined)
    return () => controller.abort()
  }, [])

  const handle = useEffectEvent(async (message: ChatMessage) => {
    if (!myId.current || message.sender_id === myId.current) return
    const watching = !document.hidden && document.hasFocus() && pathname === `/messenger/${message.chat_id}`
    if (watching || isChatMuted(message.chat_id)) return
    if (readPref('sound')) playMessageSound()
    // On screen the counter and the sound are enough; the browser notification is for when the page is out of sight.
    if (readPref('notify') && (document.hidden || !document.hasFocus())) {
      const secret = message.e2e ? await openNow(message.e2e) : undefined
      const text = message.e2e ? secret?.t || (secret?.f ? 'Файл' : '🔒 Зашифрованное сообщение') : messagePreview(message)
      showNotification(await senderTitle(message), text, message.chat_id, () => void navigate(`/messenger/${message.chat_id}`))
    }
  })

  useEffect(() => socket.subscribe((event) => {
    if (event?.type === 'message.created') void handle(event.message)
  }), [socket])
}
