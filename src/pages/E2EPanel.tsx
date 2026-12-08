import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Input, Modal } from 'glisse'
import { createE2EKey, startE2E, unlockE2E, useE2E } from '../app/e2e'
import { getCurrentProfile } from './profile-api'

const minPassword = 8
const laterKey = 'openverse-e2e-later'

/**
 * A line above the chats while encryption isn't usable here: offers to turn it on, or asks
 * for the key's password in a browser that doesn't hold the key yet.
 */
export function E2EPanel() {
  const { status } = useE2E()
  const [dialog, setDialog] = useState<'create' | 'unlock' | 'reset'>()
  const [later, setLater] = useState(() => sessionStorage.getItem(laterKey) === '1')

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    // Until it's known whether this browser holds the key, encrypted chats wait under a grey outline:
    // a failed check is tried again.
    const check = () => void getCurrentProfile(controller.signal).then((person) => startE2E(person.id)).catch(() => {
      if (!controller.signal.aborted) timer = window.setTimeout(check, 3_000)
    })
    check()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])

  if (status === 'loading' || status === 'ready') return null
  if (status === 'none' && later && !dialog) return null

  return (
    <>
      <div className="e2e-panel" role="status">
        <span aria-hidden="true">🔒</span>
        <p className="m-0 min-w-0 flex-1">
          {status === 'none'
            ? 'Включите сквозное шифрование: новые сообщения смогут прочитать только участники чата.'
            : 'Введите пароль ключа, чтобы читать зашифрованные сообщения в этом браузере.'}
        </p>
        {status === 'none' ? (
          <>
            <Button size="sm" variant="filled" onClick={() => setDialog('create')}>Включить</Button>
            <Button size="sm" onClick={() => {
              sessionStorage.setItem(laterKey, '1')
              setLater(true)
            }}>Позже</Button>
          </>
        ) : <Button size="sm" variant="filled" onClick={() => setDialog('unlock')}>Ввести пароль</Button>}
      </div>
      {dialog && <E2EDialog mode={dialog} onClose={() => setDialog(undefined)} onReset={() => setDialog('reset')} />}
    </>
  )
}

function E2EDialog({ mode, onClose, onReset }: { mode: 'create' | 'unlock' | 'reset'; onClose: () => void; onReset?: () => void }) {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const creating = mode !== 'unlock'
  const valid = creating ? password.length >= minPassword && password === repeat : password.length > 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError('')
    try {
      if (creating) await createE2EKey(password)
      else await unlockE2E(password)
      onClose()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не получилось. Попробуйте ещё раз.')
      setBusy(false)
    }
  }

  const title = mode === 'create' ? 'Сквозное шифрование' : mode === 'reset' ? 'Новый ключ' : 'Пароль ключа'

  return (
    <Modal open onOpenChange={(open) => { if (!open && !busy) onClose() }} title={title} size="sm" className="e2e-dialog">
      <form className="settings__form" onSubmit={(event) => void submit(event)}>
        {mode === 'create' && (
          <p className="m-0 e2e-dialog__text">
            Ключ шифрования создаётся в этом браузере. Его копия хранится на сервере под отдельным паролем,
            который сервер не знает: с ним вы откроете переписку на другом устройстве.
            Если забыть пароль, старые зашифрованные сообщения прочитать будет нельзя.
          </p>
        )}
        {mode === 'reset' && (
          <p className="m-0 e2e-dialog__text" role="alert">
            Будет создан новый ключ. Сообщения, зашифрованные старым ключом, прочитать больше не получится — ни здесь, ни на других устройствах.
          </p>
        )}
        {mode === 'unlock' && (
          <p className="m-0 e2e-dialog__text">Это пароль, который вы задали, когда включали шифрование. Он не совпадает с паролем входа.</p>
        )}
        <label className="settings__field">
          <span>{creating ? 'Пароль ключа' : 'Пароль'}</span>
          <Input type="password" autoComplete={creating ? 'new-password' : 'current-password'} value={password} onValueChange={setPassword} autoFocus />
          {creating && <span className="settings__counter">Не короче {minPassword} символов. Лучше не такой, как пароль входа.</span>}
        </label>
        {creating && (
          <label className="settings__field">
            <span>Повторите пароль</span>
            <Input type="password" autoComplete="new-password" value={repeat} onValueChange={setRepeat} />
          </label>
        )}
        {creating && repeat && password !== repeat && <p className="m-0 e2e-dialog__error">Пароли не совпадают.</p>}
        {error && <p className="m-0 e2e-dialog__error" role="alert">{error}</p>}
        <div className="settings__actions">
          <Button type="submit" variant="filled" loading={busy} disabled={!valid} destructive={mode === 'reset'}>
            {mode === 'create' ? 'Включить' : mode === 'reset' ? 'Создать новый ключ' : 'Открыть'}
          </Button>
          <Button type="button" disabled={busy} onClick={onClose}>Отмена</Button>
        </div>
        {mode === 'unlock' && onReset && (
          <button className="e2e-dialog__forgot" type="button" disabled={busy} onClick={onReset}>Забыли пароль? Создать новый ключ</button>
        )}
      </form>
    </Modal>
  )
}
