import { useEffect } from 'react'
import { startE2E } from '../app/e2e'
import { getCurrentProfile } from './profile-api'

/** Finds out once whether this account encrypts and whether this browser holds the key. */
export function useE2EStart() {
  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    // Until it's known whether this browser holds the key, encrypted chats wait under a grey outline:
    // a failed check is tried again.
    const check = () => void getCurrentProfile(controller.signal).then((person) => startE2E(person.id)).catch(() => {
      if (!controller.signal.aborted) timer = window.setTimeout(check, 3_000)
    })
    check()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])
}
