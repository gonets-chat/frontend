import { useRef, useState } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { Button, Glass, Slider, Switch } from 'glisse'
import { notificationPermission, notificationsSupported, playMessageSound, readPref, requestNotificationPermission, savePref } from '../app/notifications'
import { setAccountAvatar, useAccount } from '../app/use-account-name'
import { ChatAvatar } from '../components/ui/chat-avatar'
import { ProfileForm, SecurityForms } from './ProfileSettings'
import { changeAvatar, removeAvatar } from './profile-api'
import { accents, applyAccent, applyWallpaper, applyWallpaperOpacity, readAccent, readWallpaper, readWallpaperOpacity, wallpaperOpacityRange, wallpapers } from '../components/ui/appearance'
import { applyEffects, applyNavStyle, navStyles, readEffects, readNavStyle } from '../components/ui/display'
import { applyTheme, readTheme, themes } from '../components/ui/theme'
import type { Theme } from '../components/ui/theme'
import './settings-page.css'

const themeIcons: Record<Theme, typeof Sun> = { system: Monitor, light: Sun, dark: Moon }

export function ProfileSection() {
  const { name, avatar } = useAccount()
  const fileInput = useRef<HTMLInputElement>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState('')

  async function updatePhoto(task: () => Promise<{ avatar_url?: string | null }>) {
    setPhotoBusy(true)
    setPhotoError('')
    try {
      setAccountAvatar((await task()).avatar_url ?? null)
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Не удалось сменить фото.')
    } finally {
      setPhotoBusy(false)
    }
  }

  return (
    <>
      <Glass variant="regular" role="region" className="settings__card settings__account" aria-label="Фото профиля">
        <ChatAvatar className="settings__avatar" name={name} src={avatar} />
        <div className="min-w-0">
          <p className="settings__account-name m-0 truncate">{name}</p>
          <div className="settings__photo-actions">
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void updatePhoto(() => changeAvatar(file))
              }}
            />
            <Button size="sm" loading={photoBusy} onClick={() => fileInput.current?.click()}>
              {avatar ? 'Сменить фото' : 'Загрузить фото'}
            </Button>
            {avatar && <Button size="sm" destructive disabled={photoBusy} onClick={() => void updatePhoto(removeAvatar)}>Убрать</Button>}
          </div>
          {photoError && <p className="settings__muted m-0" role="alert">{photoError}</p>}
        </div>
      </Glass>
      <ProfileForm />
    </>
  )
}

export function NotificationsSection() {
  const [notify, setNotify] = useState(() => readPref('notify') && notificationPermission() === 'granted')
  const [sound, setSound] = useState(() => readPref('sound'))
  const [notifyHint, setNotifyHint] = useState('')

  async function changeNotify(on: boolean) {
    setNotifyHint('')
    if (on && !(await requestNotificationPermission())) {
      setNotifyHint('Браузер не разрешил уведомления. Разрешите их для этого сайта в настройках браузера.')
      return
    }
    savePref('notify', on)
    setNotify(on)
  }

  return (
    <Glass variant="regular" role="region" className="settings__card" aria-label="Уведомления">
        <label className="settings__row settings__row--switch">
        <span>
          Уведомления о сообщениях
          <span className="settings__muted settings__hint-inline">
            {notificationsSupported() ? 'Показываются, когда вкладка не на виду' : 'Этот браузер их не поддерживает'}
          </span>
        </span>
        <Switch
          aria-label="Уведомления о сообщениях"
          checked={notify}
          disabled={!notificationsSupported()}
          onCheckedChange={(on) => void changeNotify(on)}
        />
      </label>
      {notifyHint && <p className="settings__muted settings__hint-inline m-0" role="alert">{notifyHint}</p>}
      <label className="settings__row settings__row--switch">
        <span>
          Звук нового сообщения
          <span className="settings__muted settings__hint-inline">Когда чат, из которого пришло сообщение, не открыт</span>
        </span>
        <Switch
          aria-label="Звук нового сообщения"
          checked={sound}
          onCheckedChange={(on) => {
            savePref('sound', on)
            setSound(on)
            if (on) playMessageSound()
          }}
        />
      </label>
    </Glass>
  )
}

export function AppearanceSection() {
  const [theme, setTheme] = useState(readTheme)
  const [accent, setAccent] = useState(readAccent)
  const [wallpaper, setWallpaper] = useState(readWallpaper)
  const [wallpaperOpacity, setWallpaperOpacity] = useState(readWallpaperOpacity)

  return (
    <>
    <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-appearance">
      <h2 id="settings-appearance" className="settings__heading">Тема</h2>
      <div className="settings__themes" role="radiogroup" aria-labelledby="settings-appearance">
        {themes.map(({ value, label }) => {
          const Icon = themeIcons[value]
          return (
            <label key={value} className="settings__theme" data-theme-option={value}>
              <input
                className="sr-only"
                type="radio"
                name="theme"
                value={value}
                checked={theme === value}
                onChange={() => setTheme(applyTheme(value))}
              />
              <span className="settings__theme-preview" aria-hidden="true"><Icon size={20} /></span>
              <span>{label}</span>
            </label>
          )
        })}
      </div>
    </Glass>

    <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-accent">
      <h2 id="settings-accent" className="settings__heading">Цвет</h2>
      <p className="settings__muted settings__hint">Кнопки, ссылки и ваши сообщения</p>
      <div className="settings__accents" role="radiogroup" aria-labelledby="settings-accent">
        {accents.map(({ value, label, color }) => (
          <label key={value} className="settings__accent" title={label}>
            <input
              className="sr-only"
              type="radio"
              name="accent"
              value={value}
              checked={accent === value}
              onChange={() => setAccent(applyAccent(value))}
            />
            <span className="settings__accent-swatch" data-accent-option={value} style={color ? { background: color } : undefined} aria-hidden="true">
              <Check size={18} strokeWidth={3} />
            </span>
            <span className="sr-only">{label}</span>
          </label>
        ))}
      </div>
    </Glass>

    <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-wallpaper">
      <h2 id="settings-wallpaper" className="settings__heading">Фон</h2>
      <div className="settings__wallpapers" role="radiogroup" aria-labelledby="settings-wallpaper">
        {wallpapers.map(({ value, label }) => (
          <label key={value} className="settings__wallpaper">
            <input
              className="sr-only"
              type="radio"
              name="wallpaper"
              value={value}
              checked={wallpaper === value}
              onChange={() => setWallpaper(applyWallpaper(value))}
            />
            <span className="settings__wallpaper-preview" data-wallpaper-preview={value === 'theme' ? 'pattern-sky' : value} aria-hidden="true" />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <label className="settings__slider">
        <span>Непрозрачность фона</span>
        <Slider
          aria-label="Непрозрачность фона"
          {...wallpaperOpacityRange}
          value={wallpaperOpacity}
          onValueChange={(value) => setWallpaperOpacity(applyWallpaperOpacity(value))}
        />
        <output>{wallpaperOpacity}%</output>
      </label>
    </Glass>
    </>
  )
}

export function InterfaceSection() {
  const [navStyle, setNavStyle] = useState(readNavStyle)
  const [lightEffects, setLightEffects] = useState(() => readEffects() === 'light')

  return (
    <>
    <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-nav">
      <h2 id="settings-nav" className="settings__heading">Меню</h2>
      <div className="settings__themes" role="radiogroup" aria-labelledby="settings-nav">
        {navStyles.map(({ value, label }) => (
          <label key={value} className="settings__theme">
            <input
              className="sr-only"
              type="radio"
              name="nav"
              value={value}
              checked={navStyle === value}
              onChange={() => setNavStyle(applyNavStyle(value))}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </Glass>

    <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-effects">
      <h2 id="settings-effects" className="settings__heading">Производительность</h2>
      <label className="settings__row settings__row--switch">
        <span>
          Упрощённые эффекты
          <span className="settings__muted settings__hint-inline">Для слабых устройств</span>
        </span>
        <Switch
          aria-label="Упрощённые эффекты"
          checked={lightEffects}
          onCheckedChange={(on) => setLightEffects(applyEffects(on ? 'light' : 'full') === 'light')}
        />
      </label>
    </Glass>
    </>
  )
}

export function SecuritySection() {
  return <SecurityForms />
}
