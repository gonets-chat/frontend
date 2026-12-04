// Accent colour and wallpaper, kept like the theme: an attribute on <html> and a value in localStorage.
// index.html applies the saved values before the first paint; the CSS lives in index.css.

export const accents = [
  { value: 'theme', label: 'Как в теме', color: '' },
  { value: 'blue', label: 'Синий', color: '#3390ec' },
  { value: 'teal', label: 'Бирюзовый', color: '#1fa3a3' },
  { value: 'green', label: 'Зелёный', color: '#3a9a4e' },
  { value: 'violet', label: 'Фиолетовый', color: '#8a5cd6' },
  { value: 'pink', label: 'Розовый', color: '#d6488f' },
  { value: 'orange', label: 'Оранжевый', color: '#e07b28' },
  { value: 'red', label: 'Красный', color: '#d9473f' },
] as const

export const wallpapers = [
  { value: 'theme', label: 'Как в теме' },
  { value: 'space-1', label: 'Сирень' },
  { value: 'space-2', label: 'Янтарь' },
  { value: 'space-3', label: 'Малина' },
  { value: 'space-4', label: 'Бирюза' },
  { value: 'space-5', label: 'Лазурь' },
  { value: 'plain', label: 'Без узора' },
  { value: 'photo-map', label: 'Карта' },
] as const

export type Accent = (typeof accents)[number]['value']
export type Wallpaper = (typeof wallpapers)[number]['value']

type Setting = 'accent' | 'wallpaper'
const options = { accent: accents, wallpaper: wallpapers }

function read<T extends string>(setting: Setting): T {
  const value = document.documentElement.dataset[setting]
  return (options[setting].some((option) => option.value === value) ? value : 'theme') as T
}

function apply<T extends string>(setting: Setting, value: T): T {
  const valid = options[setting].some((option) => option.value === value)
  const next = (valid ? value : 'theme') as T
  const { dataset } = document.documentElement
  if (next === 'theme') delete dataset[setting]
  else dataset[setting] = next

  try {
    if (next === 'theme') localStorage.removeItem(`gonets-${setting}`)
    else localStorage.setItem(`gonets-${setting}`, next)
  } catch {
    // The choice stays active until the page is reloaded.
  }
  return next
}

export const readAccent = () => read<Accent>('accent')
export const applyAccent = (value: Accent) => apply('accent', value)
export const readWallpaper = () => read<Wallpaper>('wallpaper')
export const applyWallpaper = (value: Wallpaper) => apply('wallpaper', value)

// How strongly the wallpaper shows, as a percentage. Stored like the other choices; index.html applies it early.
export const wallpaperOpacityRange = { min: 20, max: 100, step: 5 } as const

export function readWallpaperOpacity(): number {
  try {
    const saved = Number(localStorage.getItem('gonets-wallpaper-opacity'))
    if (saved >= wallpaperOpacityRange.min && saved <= wallpaperOpacityRange.max) return saved
  } catch {
    // Storage is unavailable: show the wallpaper at full strength.
  }
  return wallpaperOpacityRange.max
}

export function applyWallpaperOpacity(percent: number): number {
  const value = Math.min(wallpaperOpacityRange.max, Math.max(wallpaperOpacityRange.min, Math.round(percent)))
  document.documentElement.style.setProperty('--wallpaper-opacity', String(value / 100))
  try {
    if (value === wallpaperOpacityRange.max) localStorage.removeItem('gonets-wallpaper-opacity')
    else localStorage.setItem('gonets-wallpaper-opacity', String(value))
  } catch {
    // The choice stays active until the page is reloaded.
  }
  return value
}
