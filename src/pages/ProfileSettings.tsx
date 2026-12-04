import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Glass, Input } from 'glisse'
import { setAccountName } from '../app/use-account-name'
import { personName } from './messenger-api'
import type { Person } from './messenger-api'
import { changeEmail, changePassword, getAccount, getCurrentProfile, updateProfile } from './profile-api'
import type { ProfileChanges } from './profile-api'

const bioLimit = 300

type Status = { kind: 'ok' | 'error'; text: string } | undefined

function StatusLine({ status }: { status: Status }) {
  if (!status) return null
  return <p className="settings__status m-0" data-kind={status.kind} role={status.kind === 'error' ? 'alert' : 'status'}>{status.text}</p>
}

/** Names, login and the "about me" line: no password needed. */
export function ProfileForm() {
  const [saved, setSaved] = useState<Person>()
  const [form, setForm] = useState({ first_name: '', second_name: '', username: '', bio: '' })
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>()

  function fill(person: Person) {
    setSaved(person)
    setForm({ first_name: person.first_name, second_name: person.second_name, username: person.username, bio: person.bio ?? '' })
  }

  useEffect(() => {
    const controller = new AbortController()
    getCurrentProfile(controller.signal).then(fill).catch(() => {
      if (!controller.signal.aborted) setStatus({ kind: 'error', text: 'Не удалось загрузить профиль.' })
    })
    return () => controller.abort()
  }, [])

  const changes: ProfileChanges = {}
  if (saved) {
    if (form.first_name.trim() !== saved.first_name) changes.first_name = form.first_name.trim()
    if (form.second_name.trim() !== saved.second_name) changes.second_name = form.second_name.trim()
    if (form.username.trim() !== saved.username) changes.username = form.username.trim()
    if (form.bio.trim() !== (saved.bio ?? '')) changes.bio = form.bio.trim()
  }
  const dirty = Object.keys(changes).length > 0
  const valid = form.first_name.trim() !== '' && form.second_name.trim() !== '' && form.username.trim().length >= 3

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!dirty || !valid || busy) return
    setBusy(true)
    setStatus(undefined)
    try {
      const person = await updateProfile(changes)
      fill(person)
      setAccountName(personName(person))
      setStatus({ kind: 'ok', text: 'Сохранено.' })
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Не удалось сохранить.' })
    } finally {
      setBusy(false)
    }
  }

  const set = (field: keyof typeof form) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setStatus(undefined)
  }

  return (
    <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-profile">
      <h2 id="settings-profile" className="settings__heading">Профиль</h2>
      <form className="settings__form" onSubmit={(event) => void submit(event)}>
        <div className="settings__row-fields">
          <label className="settings__field">
            <span>Имя</span>
            <Input value={form.first_name} maxLength={50} autoComplete="given-name" onValueChange={set('first_name')} />
          </label>
          <label className="settings__field">
            <span>Фамилия</span>
            <Input value={form.second_name} maxLength={50} autoComplete="family-name" onValueChange={set('second_name')} />
          </label>
        </div>
        <label className="settings__field">
          <span>Логин</span>
          <Input value={form.username} maxLength={50} autoComplete="username" icon={<span aria-hidden="true">@</span>} onValueChange={set('username')} />
        </label>
        <label className="settings__field">
          <span>О себе</span>
          <Glass variant="regular" className="settings__textarea">
            <textarea
              value={form.bio}
              maxLength={bioLimit}
              rows={3}
              placeholder="Пара слов о вас"
              onChange={(event) => set('bio')(event.currentTarget.value)}
            />
          </Glass>
          <span className="settings__counter" aria-live="off">{form.bio.length} / {bioLimit}</span>
        </label>
        <div className="settings__actions">
          <Button type="submit" variant="filled" loading={busy} disabled={!dirty || !valid}>Сохранить</Button>
          <StatusLine status={status} />
        </div>
      </form>
    </Glass>
  )
}

/** Email and password both need the current password: someone at an unlocked screen can't take the account. */
export function SecurityForms() {
  const [email, setEmail] = useState('')
  const [emailForm, setEmailForm] = useState({ next: '', password: '' })
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailStatus, setEmailStatus] = useState<Status>()
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', repeat: '' })
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordStatus, setPasswordStatus] = useState<Status>()

  useEffect(() => {
    const controller = new AbortController()
    getAccount(controller.signal).then(({ email: current }) => setEmail(current)).catch(() => undefined)
    return () => controller.abort()
  }, [])

  async function submitEmail(event: FormEvent) {
    event.preventDefault()
    if (emailBusy) return
    setEmailBusy(true)
    setEmailStatus(undefined)
    try {
      const account = await changeEmail(emailForm.next.trim(), emailForm.password)
      setEmail(account.email)
      setEmailForm({ next: '', password: '' })
      setEmailStatus({ kind: 'ok', text: 'Почта изменена.' })
    } catch (error) {
      setEmailStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Не удалось сменить почту.' })
    } finally {
      setEmailBusy(false)
    }
  }

  const mismatch = passwordForm.repeat !== '' && passwordForm.next !== passwordForm.repeat
  const passwordReady = passwordForm.current !== '' && passwordForm.next.length >= 8 && passwordForm.next === passwordForm.repeat

  async function submitPassword(event: FormEvent) {
    event.preventDefault()
    if (!passwordReady || passwordBusy) return
    setPasswordBusy(true)
    setPasswordStatus(undefined)
    try {
      await changePassword(passwordForm.current, passwordForm.next)
      setPasswordForm({ current: '', next: '', repeat: '' })
      setPasswordStatus({ kind: 'ok', text: 'Пароль изменён. На других устройствах вы вышли из аккаунта.' })
    } catch (error) {
      setPasswordStatus({ kind: 'error', text: error instanceof Error ? error.message : 'Не удалось сменить пароль.' })
    } finally {
      setPasswordBusy(false)
    }
  }

  return (
    <>
      <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-email">
        <h2 id="settings-email" className="settings__heading">Почта</h2>
        {email && <p className="settings__muted m-0">Сейчас: {email}</p>}
        <form className="settings__form" onSubmit={(event) => void submitEmail(event)}>
          <label className="settings__field">
            <span>Новая почта</span>
            <Input type="email" value={emailForm.next} autoComplete="email" onValueChange={(next) => setEmailForm((current) => ({ ...current, next }))} />
          </label>
          <label className="settings__field">
            <span>Текущий пароль</span>
            <Input type="password" value={emailForm.password} autoComplete="current-password" onValueChange={(password) => setEmailForm((current) => ({ ...current, password }))} />
          </label>
          <div className="settings__actions">
            <Button type="submit" variant="filled" loading={emailBusy} disabled={!emailForm.next.includes('@') || !emailForm.password}>Сменить почту</Button>
            <StatusLine status={emailStatus} />
          </div>
        </form>
      </Glass>

      <Glass variant="regular" role="region" className="settings__card" aria-labelledby="settings-password">
        <h2 id="settings-password" className="settings__heading">Пароль</h2>
        <form className="settings__form" onSubmit={(event) => void submitPassword(event)}>
          <label className="settings__field">
            <span>Текущий пароль</span>
            <Input type="password" value={passwordForm.current} autoComplete="current-password" onValueChange={(current) => setPasswordForm((form) => ({ ...form, current }))} />
          </label>
          <label className="settings__field">
            <span>Новый пароль</span>
            <Input type="password" value={passwordForm.next} maxLength={72} autoComplete="new-password" onValueChange={(next) => setPasswordForm((form) => ({ ...form, next }))} />
            <span className="settings__counter">Не короче 8 символов</span>
          </label>
          <label className="settings__field">
            <span>Ещё раз</span>
            <Input type="password" value={passwordForm.repeat} maxLength={72} autoComplete="new-password" onValueChange={(repeat) => setPasswordForm((form) => ({ ...form, repeat }))} />
            {mismatch && <span className="settings__status" data-kind="error" role="alert">Пароли не совпадают</span>}
          </label>
          <div className="settings__actions">
            <Button type="submit" variant="filled" loading={passwordBusy} disabled={!passwordReady}>Сменить пароль</Button>
            <StatusLine status={passwordStatus} />
          </div>
        </form>
      </Glass>
    </>
  )
}
