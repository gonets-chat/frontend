import { useEffect, useRef, useState } from 'react'
import type { FormEvent, InputHTMLAttributes } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowRight, AtSign, CircleAlert, CircleCheck, Eye, EyeOff, LockKeyhole, Mail, Send, UserRound } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type AuthMode = 'login' | 'register'
type LoginMethod = 'email' | 'username'
type LoginPreference = { method: LoginMethod; value: string }
const loginPreferenceKey = 'gonets-remembered-login'

const registrationFields = [
  { name: 'first_name', label: 'Имя', autoComplete: 'given-name', maxLength: 50, icon: UserRound },
  { name: 'second_name', label: 'Фамилия', autoComplete: 'family-name', maxLength: 50, icon: UserRound },
  { name: 'username', label: 'Имя пользователя', autoComplete: 'username', minLength: 3, maxLength: 50, icon: AtSign },
  { name: 'email', label: 'Электронная почта', type: 'email', autoComplete: 'email', placeholder: 'name@example.com', icon: Mail },
] as const

function readLoginPreference(): LoginPreference | undefined {
  try {
    const saved: Partial<LoginPreference> | null = JSON.parse(localStorage.getItem(loginPreferenceKey) ?? 'null')
    if (saved && (saved.method === 'email' || saved.method === 'username') && typeof saved.value === 'string') {
      return { method: saved.method, value: saved.value }
    }
  } catch {
    // Login works when browser storage is unavailable.
  }
}

function rememberLogin(preference?: LoginPreference) {
  try {
    if (preference) localStorage.setItem(loginPreferenceKey, JSON.stringify(preference))
    else localStorage.removeItem(loginPreferenceKey)
  } catch {
    // Login works when browser storage is unavailable.
  }
}

function AuthField({ label, icon: Icon, ...input }: InputHTMLAttributes<HTMLInputElement> & {
  name: string
  label: string
  icon: LucideIcon
}) {
  return (
    <label className="auth-page__field">
      <span>{label}</span>
      <span className="auth-page__input-frame">
        <Icon className="auth-page__field-icon" size={18} aria-hidden="true" />
        <input className="auth-page__input" required {...input} />
      </span>
    </label>
  )
}

function PasswordField({ confirming = false, ...input }: InputHTMLAttributes<HTMLInputElement> & { confirming?: boolean }) {
  const [visible, setVisible] = useState(false)
  const id = confirming ? 'auth-password-confirm' : 'auth-password'
  const VisibilityIcon = visible ? EyeOff : Eye
  const FieldIcon = confirming ? CircleCheck : LockKeyhole
  const action = visible ? 'Скрыть' : 'Показать'
  const buttonLabel = confirming ? action + ' повтор пароля' : action + ' пароль'

  return (
    <div className="auth-page__field">
      <label htmlFor={id}>{confirming ? 'Повторите пароль' : 'Пароль'}</label>
      <div className="auth-page__input-frame auth-page__password">
        <FieldIcon className="auth-page__field-icon" size={18} aria-hidden="true" />
        <input className="auth-page__input" id={id} type={visible ? 'text' : 'password'} required {...input} />
        <button className="auth-page__reveal" type="button" aria-label={buttonLabel} aria-controls={id} onClick={() => setVisible(!visible)}>
          <VisibilityIcon size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

function PasswordStrength({ password }: { password: string }) {
  if (!password.length) return <p id="auth-password-hint" className="auth-page__hint">От 8 символов</p>
  const score = Number(password.length >= 8) + Number(password.length >= 12)
    + Number(/\p{L}/u.test(password) && /\p{N}/u.test(password)) + Number(/[^\p{L}\p{N}\s]/u.test(password))
  const level = password.length < 8 || score <= 1 ? 'weak' : score === 2 ? 'fair' : 'strong'
  const label = password.length < 8 ? 'От 8 символов' : { weak: 'Слабый', fair: 'Средний', strong: 'Хороший' }[level]
  return (
    <div className="auth-page__strength" id="auth-password-hint" data-strength={level}>
      <div className="auth-page__strength-track" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => <span key={segment} data-filled={segment <= Math.max(1, score)} />)}
      </div>
      <span>{label}</span>
    </div>
  )
}

export function PremiumAuth({ mode, registeredUsername = '', onSubmit, onSuccess }: {
  mode: AuthMode
  registeredUsername?: string
  onSubmit: (credentials: Record<string, string>, signal: AbortSignal) => Promise<string | undefined>
  onSuccess: (identity: string) => void
}) {
  const { search } = useLocation()
  const registering = mode === 'register'
  const [saved] = useState(readLoginPreference)
  const [method, setMethod] = useState<LoginMethod>(() => registeredUsername ? 'username' : saved?.method ?? 'email')
  const [identifiers, setIdentifiers] = useState(() => ({
    email: saved?.method === 'email' ? saved.value : '',
    username: registeredUsername || (saved?.method === 'username' ? saved.value : ''),
  }))
  const [remember, setRemember] = useState(Boolean(saved))
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const request = useRef<AbortController>(undefined)
  useEffect(() => () => request.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return

    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const fields = registering ? registrationFields.map(({ name }) => name) : [method]
    const credentials = Object.fromEntries(fields.map((name) => [name, String(form.get(name) ?? '').trim()]))
    setError('')

    if (Object.values(credentials).some((value) => !value) || (registering && credentials.username.length < 3)) {
      setError(registering ? 'Заполните все поля. В имени пользователя должно быть хотя бы 3 символа.' : 'Введите имя пользователя или почту.')
      return
    }
    if (registering && password !== form.get('confirmPassword')) {
      setError('Пароли не совпадают.')
      event.currentTarget.querySelector<HTMLInputElement>('#auth-password-confirm')?.focus()
      return
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('Пароль слишком длинный. Сократите его и попробуйте снова.')
      return
    }

    const pending = new AbortController()
    request.current = pending
    setSubmitting(true)
    try {
      const failure = await onSubmit({ ...credentials, password }, pending.signal)
      if (pending.signal.aborted) return
      if (failure) {
        setError(failure)
        return
      }
      if (!registering) rememberLogin(remember ? { method, value: credentials[method] } : undefined)
      onSuccess(credentials[registering ? 'username' : method])
    } catch {
      if (!pending.signal.aborted) setError('Не удалось связаться с сервером. Попробуйте ещё раз.')
    } finally {
      if (!pending.signal.aborted) {
        request.current = undefined
        setSubmitting(false)
      }
    }
  }

  const title = registering ? 'Создать аккаунт' : 'С возвращением'
  const submitLabel = registering ? title : 'Войти'
  const otherMethod = method === 'email' ? 'username' : 'email'

  return (
    <section className="auth-page" data-mode={mode} aria-labelledby="auth-title">
      <header className="auth-page__intro">
        <div className="auth-page__emblem"><Send size={23} aria-hidden="true" /></div>
        <h1 id="auth-title" className="auth-page__title">{title}</h1>
        <p>{registering ? 'Заполните данные для регистрации в Гонце.' : 'Войдите в свой аккаунт Гонца.'}</p>
      </header>
      <nav className="auth-page__methods" aria-label="Авторизация">
        <Link to={{ pathname: '/login', search }} aria-current={!registering ? 'page' : undefined}>Вход</Link>
        <Link to={{ pathname: '/register', search }} aria-current={registering ? 'page' : undefined}>Регистрация</Link>
      </nav>

      {registeredUsername && <p role="status" className="auth-page__notice"><CircleCheck size={18} aria-hidden="true" /> Аккаунт создан. Теперь можно войти.</p>}
      <form className="auth-page__form" onSubmit={submit} aria-busy={submitting}>
        {registering ? (
          <div className="auth-page__registration">
            {registrationFields.map((field) => <AuthField key={field.name} {...field} />)}
          </div>
        ) : (
          <div className="auth-page__identity">
            <AuthField
              key={method}
              name={method}
              label={method === 'email' ? 'Электронная почта' : 'Имя пользователя'}
              icon={method === 'email' ? Mail : AtSign}
              type={method === 'email' ? 'email' : 'text'}
              placeholder={method === 'email' ? 'name@example.com' : undefined}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={identifiers[method]}
              onChange={(event) => setIdentifiers({ ...identifiers, [method]: event.currentTarget.value })}
            />
            <button className="auth-page__text-button" type="button" onClick={() => {
              setMethod(otherMethod)
              setError('')
            }}>{method === 'email' ? 'По имени' : 'По почте'}</button>
          </div>
        )}

        <div className="auth-page__password-group">
          <PasswordField
            name="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            minLength={registering ? 8 : undefined}
            aria-describedby={registering ? 'auth-password-hint' : undefined}
            onChange={registering ? (event) => setNewPassword(event.currentTarget.value) : undefined}
          />
          {registering && <PasswordStrength password={newPassword} />}
        </div>
        {registering ? <PasswordField confirming name="confirmPassword" autoComplete="new-password" /> : (
          <label className="auth-page__remember">
            <input type="checkbox" checked={remember} onChange={(event) => {
              setRemember(event.currentTarget.checked)
              if (!event.currentTarget.checked) rememberLogin()
            }} />
            Запомнить логин
          </label>
        )}

        {error && <p className="auth-page__error" role="alert"><CircleAlert size={18} aria-hidden="true" /> {error}</p>}
        <button className="auth-page__submit" type="submit" disabled={submitting}>
          {submitting ? 'Подождите…' : submitLabel}
          {!submitting && <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </form>
    </section>
  )
}
