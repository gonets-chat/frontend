import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CircleAlert, CircleCheck, ShieldCheck } from 'lucide-react'
import { Button } from 'glisse'
import { OtpField } from './otp-field'

const resendPause = 60

/** The second step of signing up or in: the six digits from the email. */
export function EmailCodeStep({ hint, onVerify, onResend, onBack }: {
  hint: string
  /** Resolves to an error text, or to nothing when the code was accepted. */
  onVerify: (code: string, signal: AbortSignal) => Promise<string | undefined>
  onResend: () => Promise<boolean>
  onBack: () => void
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [pause, setPause] = useState(resendPause)
  const [resending, setResending] = useState(false)
  const request = useRef<AbortController>(undefined)

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (pause <= 0) return
    const timer = window.setTimeout(() => setPause((current) => current - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [pause])

  async function verify(value: string) {
    if (request.current || value.length !== 6) return
    const pending = new AbortController()
    request.current = pending
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const failure = await onVerify(value, pending.signal)
      if (pending.signal.aborted) return
      if (failure) {
        setError(failure)
        setCode('')
      }
    } catch {
      if (!pending.signal.aborted) setError('Не удалось связаться с сервером. Попробуйте ещё раз.')
    } finally {
      if (!pending.signal.aborted) {
        request.current = undefined
        setBusy(false)
      }
    }
  }

  function change(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    setError('')
    if (digits.length === 6) void verify(digits)
  }

  async function resend() {
    if (pause > 0 || resending) return
    setResending(true)
    setError('')
    setNotice('')
    try {
      const sent = await onResend()
      setNotice(sent ? 'Новый код отправлен.' : 'Не удалось отправить код. Попробуйте позже.')
      setCode('')
      setPause(resendPause)
    } finally {
      setResending(false)
    }
  }

  return (
    <section aria-labelledby="auth-title" className="auth-code">
      <header className="auth-page__intro">
        <div className="auth-page__emblem"><ShieldCheck size={23} aria-hidden="true" /></div>
        <h1 id="auth-title" className="auth-page__title">Подтвердите почту</h1>
        <p>Мы отправили код на <strong>{hint}</strong>. Он действует 10 минут.</p>
      </header>

      <form className="auth-page__form auth-code__form" onSubmit={(event) => { event.preventDefault(); void verify(code) }} aria-busy={busy}>
        <div className="auth-page__field auth-code__field">
          <span>Код из письма</span>
          <OtpField label="Код из письма" value={code} invalid={Boolean(error)} disabled={busy} onChange={change} />
        </div>

        {notice && <p className="auth-page__notice auth-code__notice" role="status"><CircleCheck size={18} aria-hidden="true" /> {notice}</p>}
        {error && <p className="auth-page__error" role="alert"><CircleAlert size={18} aria-hidden="true" /> {error}</p>}

        <Button className="auth-page__submit" type="submit" variant="filled" size="lg" loading={busy} disabled={code.length !== 6}>
          Подтвердить
        </Button>
        <div className="auth-code__actions">
          <button className="auth-page__text-button auth-code__link" type="button" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" /> Назад
          </button>
          <button className="auth-page__text-button auth-code__link" type="button" disabled={pause > 0 || resending} onClick={() => void resend()}>
            {pause > 0 ? `Отправить ещё раз через ${pause} с` : 'Отправить ещё раз'}
          </button>
        </div>
      </form>
    </section>
  )
}
