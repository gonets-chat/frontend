import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Glass, Input, Modal } from 'glisse'
import { CommunityAvatar } from './CommunityAvatar'
import { communityIcon } from './community-list'
import { changeCommunityAvatar, removeCommunityAvatar, updateCommunity } from './community-data'
import type { CommunityChanges, CommunityProfile } from './community-data'
import './settings-page.css'

const descriptionLimit = 500

/** The owner's window: the picture (changed at once), then the name, category and description. */
export function CommunityEditor({ community, onChange, onClose }: {
  community: CommunityProfile
  onChange: (community: CommunityProfile) => void
  onClose: () => void
}) {
  const [form, setForm] = useState({
    name: community.name,
    category: community.category ?? '',
    description: community.description ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [picture, setPicture] = useState<'idle' | 'busy'>('idle')
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const changes: CommunityChanges = {}
  if (form.name.trim() !== community.name) changes.name = form.name.trim()
  if (form.category.trim() !== (community.category ?? '')) changes.category = form.category.trim()
  if (form.description.trim() !== (community.description ?? '')) changes.description = form.description.trim()
  const dirty = Object.keys(changes).length > 0
  const valid = form.name.trim().length > 0

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dirty || !valid || busy) return
    setBusy(true)
    setError('')
    try {
      onChange(await updateCommunity(community.slug, changes))
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось сохранить.')
    } finally {
      setBusy(false)
    }
  }

  async function changePicture(task: () => Promise<CommunityProfile>) {
    setPicture('busy')
    setError('')
    try {
      onChange(await task())
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось изменить картинку.')
    } finally {
      setPicture('idle')
    }
  }

  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose() }} title="Сообщество" size="md" className="community-editor">
      <form className="settings__form" onSubmit={(event) => void save(event)}>
        <div className="community-editor__picture">
          <CommunityAvatar id={community.slug} icon={communityIcon(community.slug)} src={community.avatar_url} className="community-editor__avatar" />
          <div className="community-editor__picture-actions">
            <Button type="button" size="sm" loading={picture === 'busy'} onClick={() => fileInput.current?.click()}>
              {community.avatar_url ? 'Заменить картинку' : 'Загрузить картинку'}
            </Button>
            {community.avatar_url && (
              <Button type="button" size="sm" destructive disabled={picture === 'busy'} onClick={() => void changePicture(() => removeCommunityAvatar(community.slug))}>
                Убрать
              </Button>
            )}
            <span className="settings__counter">JPEG, PNG или WebP, до 3 МБ</span>
          </div>
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            tabIndex={-1}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void changePicture(() => changeCommunityAvatar(community.slug, file))
            }}
          />
        </div>

        <label className="settings__field">
          <span>Название</span>
          <Input value={form.name} maxLength={120} onValueChange={(name) => setForm((current) => ({ ...current, name }))} />
        </label>
        <label className="settings__field">
          <span>Категория</span>
          <Input value={form.category} maxLength={80} placeholder="Например, Кино" onValueChange={(category) => setForm((current) => ({ ...current, category }))} />
        </label>
        <label className="settings__field">
          <span>Описание</span>
          <Glass variant="regular" className="settings__textarea">
            <textarea
              value={form.description}
              maxLength={descriptionLimit}
              rows={3}
              placeholder="О чём это сообщество"
              onChange={(event) => {
                const description = event.currentTarget.value
                setForm((current) => ({ ...current, description }))
              }}
            />
          </Glass>
          <span className="settings__counter" aria-live="off">{form.description.length} / {descriptionLimit}</span>
        </label>
        {error && <p className="m-0 community-editor__error" role="alert">{error}</p>}
        <div className="settings__actions">
          <Button type="submit" variant="filled" loading={busy} disabled={!dirty || !valid}>Сохранить</Button>
          <Button type="button" onClick={onClose}>Отмена</Button>
        </div>
      </form>
    </Modal>
  )
}
