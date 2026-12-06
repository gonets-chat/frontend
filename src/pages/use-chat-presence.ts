import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { getFriends } from './friends-api'
import { getChatPresence } from './messenger-api'
import type { MessengerSocket } from './messenger-socket'

/** Who is online among your friends or the people in your chats, kept current by the socket. */
export function useChatPresence(scope: 'chats' | 'friends' = 'chats') {
  return usePresence(useOutletContext<MessengerSocket>(), scope)
}

/** The same with the socket handed in: the messenger's pages get it inside their own context. */
export function usePresence(socket: MessengerSocket, scope: 'chats' | 'friends' = 'chats') {
  const [presence, setPresence] = useState(() => new Map<string, boolean>())

  useEffect(() => {
    let pending: { controller: AbortController; updates: Map<string, boolean> } | undefined
    const unsubscribe = socket.subscribePresence((update) => {
      if (update) {
        pending?.updates.set(update.user_id, update.is_online)
        setPresence((current) => new Map(current).set(update.user_id, update.is_online))
        return
      }

      pending?.controller.abort()
      const snapshot = { controller: new AbortController(), updates: new Map<string, boolean>() }
      pending = snapshot
      const signal = snapshot.controller.signal
      const request = scope === 'friends'
        ? getFriends(signal).then(({ friends }) => new Map(friends.map((person) => [person.id, person.is_online])))
        : getChatPresence(signal)
      void request.then((current) => {
        if (!snapshot.controller.signal.aborted) setPresence(new Map([...current, ...snapshot.updates]))
      }).catch(() => { /* Keep known statuses until a presence event or reconnection. */ }).finally(() => {
        if (pending === snapshot) pending = undefined
      })
    })
    return () => {
      unsubscribe()
      pending?.controller.abort()
    }
  }, [socket, scope])
  return presence
}
