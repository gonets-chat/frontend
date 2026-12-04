const storageKey = 'gonets-theme'
export const themes = [
  { value: 'system', label: 'Системная' },
  { value: 'light', label: 'Светлая' },
  { value: 'dark', label: 'Тёмная' },
] as const

export type Theme = (typeof themes)[number]['value']

function parseTheme(value: string | undefined): Theme {
  return themes.find((theme) => theme.value === value)?.value ?? 'system'
}

export function readTheme() {
  return parseTheme(document.documentElement.dataset.theme)
}

/** Applies a theme to the page and remembers it for the next visit. */
export function applyTheme(value: string) {
  const next = parseTheme(value)
  const { dataset } = document.documentElement
  if (next === 'system') delete dataset.theme
  else dataset.theme = next

  try {
    if (next === 'system') localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, next)
  } catch {
    // The selected theme stays active until the page is reloaded.
  }
  return next
}
