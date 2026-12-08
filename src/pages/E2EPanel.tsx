import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Glass, Input, Modal } from 'glisse'
import { createE2EKey, unlockE2E, useE2E } from '../app/e2e'
import { useE2EStart } from './use-e2e-start'

const minPassword = 8
const laterKey = 'openverse-e2e-later'

/**
 * A notice floating over the top of the messenger while encryption isn't usable here: offers
 * to turn it on, or asks for the key's password in a browser that doesn't hold the key yet.
 * "Позже" hides it until the tab closes; the same is always in Settings → Шифрование.
 */
export function E2EPanel() {
  const { status } = useE2E()
  const [dialog, setDialog] = useState<'create' | 'unlock' | 'reset'>()
  // Re-renders after "Позже"; what was put off is kept for the tab, per state.
  const [, setPutOff] = useState(0)
  useE2EStart()

  if (status === 'loading' || status === 'ready') return null
  const hidden = sessionStorage.getItem(laterKey) === status

  return (
    <>
      {!hidden && (
        <Glass variant="regular" className="e2e-panel" role="status">
          <span aria-hidden="true">🔒</span>
          <p className="m-0 min-w-0 flex-1">
            {status === 'none'
              ? 'Включите сквозное шифрование: новые сообщения смогут прочитать только участники чата.'
              : 'Введите пароль ключа, чтобы читать зашифрованные сообщения в этом браузере.'}
          </p>
          <span className="e2e-panel__actions">
            <Button size="sm" variant="filled" onClick={() => setDialog(status === 'none' ? 'create' : 'unlock')}>
              {status === 'none' ? 'Включить' : 'Ввести пароль'}
            </Button>
            <Button size="sm" onClick={() => {
              sessionStorage.setItem(laterKey, status)
              setPutOff((count) => count + 1)
            }}>Позже</Button>
          </span>
        </Glass>
      )}
      {dialog && <E2EDialog mode={dialog} onClose={() => setDialog(undefined)} onReset={() => setDialog('reset')} />}
    </>
  )
}

/** Turning encryption on, entering the key's password, or replacing a forgotten key. */
export function E2EDialog({ mode, onClose, onReset }: { mode: 'create' | 'unlock' | 'reset'; onClose: () => void; onReset?: () => void }) {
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
