// How heavy the app's glass is. Kept like the theme: an attribute on <html>
// and a value in localStorage; index.html applies the saved values before the first paint.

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
