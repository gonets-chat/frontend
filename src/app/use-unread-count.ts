import { useEffect, useEffectEvent, useState } from 'react'
import { useLocation } from 'react-router'
import { apiRequest } from '../pages/messenger-api'
import type { MessengerSocket } from '../pages/messenger-socket'

type ChatUnread = { unread_count?: number }

/** Unread messages across all chats, as VK shows beside "Messenger". It refreshes when a message
    arrives or is read, and on every page change (reading a chat clears it without an event here). */
export function useUnreadCount(socket: MessengerSocket) {
  const { pathname } = useLocation()
  const [count, setCount] = useState(0)

  const refresh = useEffectEvent(async (signal: AbortSignal) => {
    try {
      const chats = await apiRequest<ChatUnread[]>('/chat/all', { signal })
      if (!signal.aborted) setCount(chats.reduce((sum, chat) => sum + (chat.unread_count ?? 0), 0))
    } catch {
      // Keep the last count: the next event or page change tries again.
    }
  })

  useEffect(() => {
    let timer: number | undefined
    let controller: AbortController | undefined
    function schedule(delay: number) {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        controller?.abort()
        controller = new AbortController()
        void refresh(controller.signal)
      }, delay)
    }
    schedule(pathname.startsWith('/messenger/') ? 800 : 100)
    const stop = socket.subscribe(() => schedule(150))
    const stopRead = socket.subscribeRead(() => schedule(150))
    const stopChanged = socket.subscribeChatChanged(() => schedule(150))
    return () => {
      stop()
      stopRead()
      stopChanged()
      window.clearTimeout(timer)
      controller?.abort()
    }
  }, [socket, pathname])

  return count
}
