const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** "в сети", "был(а) в сети в 14:05", "…вчера в 14:05" or "…12 марта", as VK and Telegram say it. */
export function presenceLabel(online: boolean, lastSeen?: string | null, now = new Date()) {
  if (online) return 'в сети'
  if (!lastSeen) return 'не в сети'
  const date = new Date(lastSeen)
  if (Number.isNaN(date.getTime())) return 'не в сети'
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000)
  if (minutes < 1) return 'был(а) в сети только что'
  if (minutes < 60) return `был(а) в сети ${minutes} мин. назад`
  if (sameDay(date, now)) return `был(а) в сети в ${time.format(date)}`
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return `был(а) в сети вчера в ${time.format(date)}`
  return `был(а) в сети ${day.format(date)}`
}
