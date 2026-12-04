import { Link, Outlet, useLocation, useMatch, useNavigate } from 'react-router'
import { Send } from 'lucide-react'
import { accountDestination, setAccountLabel } from '../app/session'
import { PremiumAuth } from '../components/ui/premium-auth'
import type { AuthMode } from '../components/ui/premium-auth'
import { ThemePicker } from '../components/ui/theme-picker'
import { AuthCrowd } from './AuthCrowd'
import './auth-page.css'

async function getAuthError(response: Response, mode: AuthMode) {
  if (response.status === 409 && mode === 'register') {
    const body: { detail?: unknown } | null = await response.json().catch(() => null)
    return typeof body?.detail === 'string'
      ? body.detail
      : 'Имя пользователя или почта уже заняты.'
  }

  if (response.status === 429) {
    const wait = Number(response.headers.get('Retry-After'))
    return Number.isFinite(wait) && wait > 0
      ? `Слишком много попыток входа. Повторите через ${wait} сек.`
      : 'Слишком много попыток входа. Попробуйте немного позже.'
  }

  if (response.status === 422) {
    return 'Проверьте заполнение полей и формат электронной почты.'
  }

  if (mode === 'login' && [400, 401].includes(response.status)) {
    return 'Неверные данные для входа. Проверьте логин и пароль.'
  }

  return 'Не удалось выполнить запрос. Попробуйте ещё раз.'
}

export function LoginPage() {
  const { state } = useLocation()
  const registeredUsername = typeof state?.registeredUsername === 'string' ? state.registeredUsername : ''
  return <AuthPage mode="login" registeredUsername={registeredUsername} />
}

export function RegisterPage() {
  return <AuthPage mode="register" />
}

export function AuthLayout() {
  const isLogin = useMatch('/login') !== null

  return (
    <div className="auth-shell">
      {isLogin && <AuthCrowd />}
      <header className="auth-shell__header">
        <Link className="auth-shell__brand" to="/">
          <span className="auth-shell__mark"><Send size={16} aria-hidden="true" /></span>
          Гонец
        </Link>
        <ThemePicker />
      </header>
      <main className="auth-shell__main">
        <Outlet />
      </main>
    </div>
  )
}

function AuthPage({ mode, registeredUsername }: { mode: AuthMode; registeredUsername?: string }) {
  const navigate = useNavigate()
  const { search } = useLocation()

  async function authenticate(credentials: Record<string, string>, signal: AbortSignal) {
    const response = await fetch(`/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(credentials),
      signal,
    })
    return response.ok ? undefined : getAuthError(response, mode)
  }

  function onSuccess(identity: string) {
    if (mode === 'register') {
      void navigate({ pathname: '/login', search }, { replace: true, state: { registeredUsername: identity } })
    } else {
      setAccountLabel(identity)
      void navigate(accountDestination(search), { replace: true })
    }
  }

  return <PremiumAuth key={mode} mode={mode} registeredUsername={registeredUsername} onSubmit={authenticate} onSuccess={onSuccess} />
}
