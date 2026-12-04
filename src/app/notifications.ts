// Browser notifications and the message sound. Both are the person's choice, kept in localStorage:
// the sound is on by default, notifications only after they allow them in the settings.

const keys = { notify: 'gonets-notify', sound: 'gonets-sound' } as const
type Pref = keyof typeof keys

export function readPref(pref: Pref) {
  try {
    const value = localStorage.getItem(keys[pref])
    return value === null ? pref === 'sound' : value === 'on'
  } catch {
    return pref === 'sound'
  }
}

export function savePref(pref: Pref, on: boolean) {
  try {
    localStorage.setItem(keys[pref], on ? 'on' : 'off')
  } catch {
    // The choice holds until the page is reloaded.
  }
}

export const notificationsSupported = () => typeof Notification !== 'undefined'

export function notificationPermission(): NotificationPermission {
  return notificationsSupported() ? Notification.permission : 'denied'
}

/** Asks the browser for permission; it has to come from a click. */
export async function requestNotificationPermission() {
  if (!notificationsSupported()) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  return (await Notification.requestPermission()) === 'granted'
}

let audio: AudioContext | undefined

/** Two short rising notes, made on the spot so there is no sound file to load. */
export function playMessageSound() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const start = audio.currentTime
    ;[880, 1175].forEach((frequency, index) => {
      const oscillator = audio!.createOscillator()
      const gain = audio!.createGain()
      const at = start + index * 0.11
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.18, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
      oscillator.connect(gain).connect(audio!.destination)
      oscillator.start(at)
      oscillator.stop(at + 0.25)
    })
  } catch {
    // No sound where the browser doesn't allow one yet (no click on the page so far).
  }
}

export function showNotification(title: string, body: string, tag: string, onClick: () => void) {
  if (notificationPermission() !== 'granted') return
  const notification = new Notification(title, { body, tag, icon: '/favicon.svg' })
  notification.onclick = () => {
    window.focus()
    onClick()
    notification.close()
  }
}
