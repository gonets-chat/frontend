import { useEffect, useState } from 'react'
import { Link2, Bell, BellOff, FileText, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Modal, SegmentedControl } from 'glisse'
import { ProfileCard, ProfileTile } from '../components/ui/profile-card'
import { PhotoViewer } from '../components/ui/photo-viewer'
import type { Photo } from '../components/ui/photo-viewer'
import { isChatMuted, setChatMuted } from '../app/notifications'
import { getChatMedia } from './messenger-api'
import { useFileUrl, useShownMessage } from './secure-message'
import type { ChatMessage, Person } from './messenger-api'
import './profile-sheet.css'

type Kind = 'photo' | 'file'
type Media = { items: ChatMessage[]; more: boolean; loading: boolean; failed: boolean }

const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`
}

/** Newest first, under a heading for each month, as Telegram lists a chat's photos. */
function byMonth(items: ChatMessage[]) {
  const months = new Map<string, ChatMessage[]>()
  for (const item of [...items].reverse()) {
    const month = monthFormat.format(new Date(item.created_at)).replace(/\s*г\.$/, '')
    months.set(month, [...(months.get(month) ?? []), item])
  }
  return [...months]
}

/** Who someone is, opened from a chat: their card, buttons for the profile, this chat's notifications
    and a link, then the photos and files of the chat with them. In a group there's no chat of two, so no media. */
export function ProfileSheet({ person, status, online = false, chatId, onClose }: {
  person: Person
  status?: string
  online?: boolean
  /** The direct chat with this person, whose photos and files the window lists. */
  chatId?: string
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [muted, setMuted] = useState(() => (chatId ? isChatMuted(chatId) : false))
  const [linkCopied, setLinkCopied] = useState(false)
  const [kind, setKind] = useState<Kind>('photo')
  const [media, setMedia] = useState<Record<Kind, Media>>({
    photo: { items: [], more: false, loading: true, failed: false },
    file: { items: [], more: false, loading: true, failed: false },
  })
  const [photo, setPhoto] = useState<Photo>()
  const current = media[kind]

  function show(which: Kind, page: { items: ChatMessage[]; has_more: boolean }, older: boolean) {
    setMedia((all) => ({
      ...all,
      [which]: { items: older ? [...page.items, ...all[which].items] : page.items, more: page.has_more, loading: false, failed: false },
    }))
  }

  function fail(which: Kind) {
    setMedia((all) => ({ ...all, [which]: { ...all[which], loading: false, failed: true } }))
  }

  /** Again after a failure, or the older ones before what's shown. */
  async function load(which: Kind, before?: string) {
    setMedia((all) => ({ ...all, [which]: { ...all[which], loading: true, failed: false } }))
    try {
      show(which, await getChatMedia(chatId!, which, before), Boolean(before))
    } catch {
      fail(which)
    }
  }

  useEffect(() => {
    if (!chatId) return
    const controller = new AbortController()
    for (const which of ['photo', 'file'] as const) {
      getChatMedia(chatId, which, undefined, controller.signal)
        .then((page) => show(which, page, false))
        .catch(() => { if (!controller.signal.aborted) fail(which) })
    }
    return () => controller.abort()
  }, [chatId])

  function toggleMuted() {
    if (!chatId) return
    setChatMuted(chatId, !muted)
    setMuted(!muted)
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/friends/${person.id}`)
      setLinkCopied(true)
      window.setTimeout(() => setLinkCopied(false), 1_500)
    } catch {
      // No clipboard: the profile button still leads there.
    }
  }

  function openProfile() {
    onClose()
    void navigate(`/friends/${person.id}`)
  }

  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose() }} aria-label="Профиль" size="md" className="profile-sheet">
      <div className="profile-sheet__body">
        <ProfileCard
          person={person}
          status={status}
          onlineStatus={online}
          headingId="profile-sheet-name"
          actions={(
            <>
              <ProfileTile icon={<UserRound size={22} />} label="Профиль" onClick={openProfile} />
              {chatId && (
                <ProfileTile
                  icon={muted ? <BellOff size={22} /> : <Bell size={22} />}
                  label={muted ? 'Выключены' : 'Включены'}
                  pressed={!muted}
                  onClick={toggleMuted}
                />
              )}
              <ProfileTile icon={<Link2 size={22} />} label={linkCopied ? 'Скопировано' : 'Ссылка'} onClick={() => void copyLink()} />
            </>
          )}
        />

        {chatId && (
          <section className="profile-sheet__media" aria-label="Вложения чата">
            <SegmentedControl
              aria-label="Вложения"
              value={kind}
              onValueChange={(value) => setKind(value as Kind)}
              items={[{ value: 'photo', label: 'Фотографии' }, { value: 'file', label: 'Файлы' }]}
            />
            {current.items.length === 0 && !current.loading && !current.failed && (
              <p className="profile-sheet__empty m-0">{kind === 'photo' ? 'Фотографий пока нет.' : 'Файлов пока нет.'}</p>
            )}
            {current.failed && (
              <p className="profile-sheet__empty m-0" role="alert">
                Не удалось загрузить. <button className="profile-sheet__more" type="button" onClick={() => void load(kind)}>Повторить</button>
              </p>
            )}
            {byMonth(current.items).map(([month, items]) => (
              <div key={month} className="profile-sheet__month">
                <h3 className="profile-sheet__month-title m-0">{month}</h3>
                {kind === 'photo' ? (
                  <ul className="profile-sheet__photos m-0 list-none p-0" role="list">
                    {items.map((item) => <SheetPhoto key={item.id} item={item} onOpen={setPhoto} />)}
                  </ul>
                ) : (
                  <ul className="profile-sheet__files m-0 list-none p-0" role="list">
                    {items.map((item) => <SheetFile key={item.id} item={item} />)}
                  </ul>
                )}
              </div>
            ))}
            {current.loading && <p className="profile-sheet__empty m-0" role="status">Загружаем…</p>}
            {current.more && !current.loading && (
              <button className="profile-sheet__more" type="button" onClick={() => void load(kind, current.items[0]?.id)}>Показать ещё</button>
            )}
          </section>
        )}
      </div>
      {photo && <PhotoViewer photo={photo} onClose={() => setPhoto(undefined)} />}
    </Modal>
  )
}

/** A photo of the chat; an encrypted one is decrypted here first. */
function SheetPhoto({ item: original, onOpen }: { item: ChatMessage; onOpen: (photo: Photo) => void }) {
  const item = useShownMessage(original)
  const src = useFileUrl(item)
  return (
    <li>
      <button
        className="profile-sheet__photo"
        type="button"
        disabled={!src}
        aria-label={`Открыть фото от ${dateFormat.format(new Date(item.created_at))}`}
        onClick={(event) => src && onOpen({ src, alt: item.text || 'Фотография', opener: event.currentTarget })}
      >
        {src && <img src={src} alt="" loading="lazy" />}
      </button>
    </li>
  )
}

function SheetFile({ item: original }: { item: ChatMessage }) {
  const item = useShownMessage(original)
  const href = useFileUrl(item)
  return (
    <li>
      <a className="profile-sheet__file" href={href} download={item.attachment?.name}>
        <span className="profile-sheet__file-icon" aria-hidden="true"><FileText size={20} /></span>
        <span className="min-w-0">
          <span className="block truncate">{item.attachment?.name}</span>
          <span className="profile-sheet__file-meta block">
            {item.attachment ? fileSize(item.attachment.size) : ''} · {dateFormat.format(new Date(item.created_at))}
          </span>
        </span>
      </a>
    </li>
  )
}
