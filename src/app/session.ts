import { replace } from 'react-router'
import type { LoaderFunctionArgs, ActionFunctionArgs } from 'react-router'
import { clearCache } from './loader-cache'
import { forgetE2E } from './e2e'

const accountLabelKey = 'gonets-account-label'

export function getAccountLabel() {
  try {
    return sessionStorage.getItem(accountLabelKey) || 'Аккаунт'
  } catch {
    return 'Аккаунт'
  }
}

export function setAccountLabel(label: string) {
  try {
    if (label) sessionStorage.setItem(accountLabelKey, label)
    else sessionStorage.removeItem(accountLabelKey)
    sessionStorage.removeItem('gonets-account-profile')
  } catch {
    // Browser storage is optional.
  }
}

export function accountDestination(search: string) {
  const next = new URLSearchParams(search).get('next')
  return next && /^\/(?:profile|communities\/[a-z0-9-]+|(?:friends|messenger)(?:\/[a-z0-9-]+)?)(?:\?[^#]*)?$/i.test(next) ? next : '/messenger'
}

let pendingRefresh: Promise<Response> | undefined

function probeSession(signal: AbortSignal) {
  return fetch('/auth/session', { credentials: 'same-origin', cache: 'no-store', signal })
}

async function restoreSession() {
  const signal = AbortSignal.timeout(12_000)
  const current = await probeSession(signal)
  if (current.status !== 401) return current

  const refreshed = await fetch('/auth/refresh', { method: 'POST', credentials: 'same-origin', signal })
  if (refreshed.status !== 409) return refreshed

  // Browsers without Web Locks may receive the new cookie from another tab slightly later.
  for (const delay of [100, 250, 500]) {
    await new Promise((resolve) => window.setTimeout(resolve, delay))
    const updated = await probeSession(signal)
    if (updated.status !== 401) return updated
  }
  return current
}

export async function requestSessionRefresh(signal?: AbortSignal | null) {
  signal?.throwIfAborted()
  pendingRefresh ??= (
    navigator.locks ? navigator.locks.request('gonets-session-refresh', restoreSession) : restoreSession()
  ).finally(() => { pendingRefresh = undefined })
  const response = await pendingRefresh
  signal?.throwIfAborted()
  return response
}

export async function refreshSession(signal?: AbortSignal | null) {
  const response = await requestSessionRefresh(signal).catch(() => {
    signal?.throwIfAborted()
    throw new Response('Не удалось проверить сессию. Повторите попытку.', { status: 503, statusText: 'Session unavailable' })
  })
  if (response.ok) return true
  if ([400, 401, 403].includes(response.status)) return false
  throw new Response('Не удалось проверить сессию. Повторите попытку.', { status: 503 })
}

export async function requireSession({ request }: LoaderFunctionArgs) {
  if (await refreshSession(request.signal)) return null

  const { pathname, search } = new URL(request.url)
  if (pathname === '/') return replace('/login')

  const query = new URLSearchParams({ next: pathname + search })
  return replace(`/login?${query}`)
}

export async function redirectSignedIn({ request }: LoaderFunctionArgs) {
  // On the sign-in pages nothing read for an earlier account may show up for the next one.
  clearCache()
  if (!await refreshSession(request.signal)) return null
  return replace(accountDestination(new URL(request.url).search))
}

export async function signOut({ request }: ActionFunctionArgs) {
  try {
    const response = await fetch('/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      signal: request.signal,
    })
    if (response.ok) {
      clearCache()
      // The key stays only on the server, under its password.
      await forgetE2E()
      setAccountLabel('')
      return replace('/login')
    }
  } catch {
    // Keep the current screen available when the server cannot be reached.
  }

  return { error: 'Не удалось выйти. Попробуйте ещё раз.' }
}
