import { useRef, useState, useSyncExternalStore } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { applyTheme, readTheme, themes } from './theme'
import './theme-picker.css'

const darkScheme = '(prefers-color-scheme: dark)'

function subscribeToColorScheme(onChange: () => void) {
  const query = window.matchMedia(darkScheme)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function isSystemDark() {
  return window.matchMedia(darkScheme).matches
}

export function ThemePicker() {
  const [theme, setTheme] = useState(readTheme)
  const systemDark = useSyncExternalStore(subscribeToColorScheme, isSystemDark)
  const options = useRef<HTMLDetailsElement>(null)
  const summary = useRef<HTMLElement>(null)

  function changeTheme(value: string) {
    setTheme(applyTheme(value))
  }

  const picker = (
    <label className="theme-picker">
      <span>Тема</span>
      <select value={theme} onChange={(event) => {
        changeTheme(event.currentTarget.value)
        if (options.current) {
          options.current.open = false
          summary.current?.focus()
        }
      }}>
        {themes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  )

  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  return (
    <div className="theme-switcher">
      <button
        className="theme-switch"
        type="button"
        role="switch"
        aria-label="Тёмная тема"
        aria-checked={dark}
        title={dark ? 'Включить светлую тему' : 'Включить тёмную тему'}
        onClick={() => changeTheme(dark ? 'light' : 'dark')}
      >
        <span className="theme-switch__sky" aria-hidden="true">
          <span className="theme-switch__clouds" />
          <span className="theme-switch__stars" />
          <span className="theme-switch__orb" />
        </span>
      </button>
      <details
        ref={options}
        className="theme-switcher__options"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.stopPropagation()
            event.currentTarget.open = false
            summary.current?.focus()
          }
        }}
      >
        <summary ref={summary} aria-label="Настройки темы" title="Настройки темы">
          <SlidersHorizontal size={17} aria-hidden="true" />
        </summary>
        <div className="theme-switcher__panel">{picker}</div>
      </details>
    </div>
  )
}
