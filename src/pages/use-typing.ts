import { useEffect, useState } from 'react'
import type { MessengerSocket } from './messenger-socket'

const typingLifetime = 5_000

/** Who is typing, by chat. A person counts as typing for five seconds after their last signal,
    since senders repeat it every few seconds while the keys keep moving. */
export function useTyping(socket: MessengerSocket) {
  const [typing, setTyping] = useState(() => new Map<string, Map<string, number>>())

  useEffect(() => {
    const timers = new Map<string, number>()
    function stop(chatId: string, userId: string) {
      setTyping((current) => {
        const chat = current.get(chatId)
        if (!chat?.has(userId)) return current
        const next = new Map(current)
        const people = new Map(chat)
        people.delete(userId)
        if (people.size) next.set(chatId, people)
        else next.delete(chatId)
        return next
      })
    }
    const unsubscribe = socket.subscribeTyping(({ chat_id, user_id }) => {
      setTyping((current) => new Map(current).set(chat_id, new Map(current.get(chat_id)).set(user_id, Date.now())))
      const key = `${chat_id}:${user_id}`
      window.clearTimeout(timers.get(key))
      timers.set(key, window.setTimeout(() => { timers.delete(key); stop(chat_id, user_id) }, typingLifetime))
    })
    // Someone who sends a message has stopped typing.
    const unsubscribeMessages = socket.subscribe((event) => {
      if (event?.type === 'message.created') stop(event.message.chat_id, event.message.sender_id)
    })
    return () => {
      unsubscribe()
      unsubscribeMessages()
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [socket])

  return typing
}
