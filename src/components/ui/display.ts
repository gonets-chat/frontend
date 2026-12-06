import { useSyncExternalStore } from 'react'

// How the app is laid out and how heavy its glass is. Kept like the theme: an attribute on <html>
// and a value in localStorage; index.html applies the saved values before the first paint.

export const navStyles = [
  { value: 'menu', label: 'Плашка' },
  { value: 'list', label: 'Список' },
] as const

export type NavStyle = (typeof navStyles)[number]['value']
export type Effects = 'full' | 'light'

const { documentElement: html } = document

function save(key: string, value: string | undefined) {
  try {
    if (value === undefined) localStorage.removeItem(`gonets-${key}`)
    else localStorage.setItem(`gonets-${key}`, value)
  } catch {
    // The choice stays active until the page is reloaded.
  }
}

export function readNavStyle(): NavStyle {
  return html.dataset.nav === 'list' ? 'list' : 'menu'
}

export function applyNavStyle(value: NavStyle): NavStyle {
  if (value === 'list') html.dataset.nav = 'list'
  else delete html.dataset.nav
  save('nav', value === 'list' ? 'list' : undefined)
  return value
}

export function readEffects(): Effects {
  return html.dataset.effects === 'light' ? 'light' : 'full'
}

/** "light" is for slow devices: glass keeps its frost and tint but stops bending what's behind it,
    which is most of what it costs. */
export function applyEffects(value: Effects): Effects {
  if (value === 'light') {
    html.dataset.effects = 'light'
    html.dataset.glisseRefraction = 'off'
  } else {
    delete html.dataset.effects
    // Phones never bend glass (see index.html), whatever this setting says.
    if (html.dataset.device !== 'touch') delete html.dataset.glisseRefraction
  }
  save('effects', value === 'light' ? 'light' : undefined)
  return value
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(html, { attributes: true, attributeFilter: ['data-nav'] })
  return () => observer.disconnect()
}

export function useNavStyle() {
  return useSyncExternalStore(subscribe, readNavStyle)
}

// Matches the app shell's breakpoint for the bottom navigation.
const narrowScreen = '(width < 42rem)'

function subscribeToWidth(onChange: () => void) {
  const query = window.matchMedia(narrowScreen)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function useNarrowScreen() {
  return useSyncExternalStore(subscribeToWidth, () => window.matchMedia(narrowScreen).matches)
}
