import { useEffect, useState, useSyncExternalStore } from 'react'
import { getAccountLabel } from './session'
import { personName } from '../pages/messenger-api'
import { getCurrentProfile } from '../pages/profile-api'

// The avatar can change on the settings page while the menu is on screen, so a new one is
// announced here and every account button picks it up.
let avatarOverride: string | null | undefined
let nameOverride: string | undefined
const listeners = new Set<() => void>()

export function setAccountAvatar(url: string | null) {
  avatarOverride = url
  listeners.forEach((listener) => listener())
}

export function setAccountName(name: string) {
  nameOverride = name
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The signed-in person: the saved login label first, then the name and photo from their profile. */
export function useAccount() {
  const [account, setAccount] = useState<{ name: string; avatar: string | null }>(() => ({ name: getAccountLabel(), avatar: null }))
  const override = useSyncExternalStore(subscribe, () => avatarOverride)
  const renamed = useSyncExternalStore(subscribe, () => nameOverride)

  useEffect(() => {
    const controller = new AbortController()
    void getCurrentProfile(controller.signal).then((person) => {
      if (person && !controller.signal.aborted) setAccount({ name: personName(person), avatar: person.avatar_url ?? null })
    }).catch(() => { /* Keep the login label if the account details are unavailable. */ })
    return () => controller.abort()
  }, [])

  return { name: renamed ?? account.name, avatar: override === undefined ? account.avatar : override }
}

export function useAccountName() {
  return useAccount().name
}
