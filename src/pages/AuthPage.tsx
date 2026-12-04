import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { Send } from 'lucide-react'
import { accountDestination, setAccountLabel } from '../app/session'
import { PremiumAuth } from '../components/ui/premium-auth'
import type { AuthIdentity, AuthMode, AuthResult } from '../components/ui/premium-auth'
import { ThemePicker } from '../components/ui/theme-picker'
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
  return <AuthPage mode="login" />
}

export function RegisterPage() {
  return <AuthPage mode="register" />
}

export function AuthLayout() {
  return (
    <div className="auth-shell">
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

async function getCodeError(response: Response) {
  if (response.status === 400) return 'Неверный код. Проверьте письмо и попробуйте ещё раз.'
  if (response.status === 410) return 'Код истёк или попыток не осталось. Отправьте новый.'
  if (response.status === 429) {
    const wait = Number(response.headers.get('Retry-After'))
    return Number.isFinite(wait) && wait > 0 ? `Слишком много попыток. Повторите через ${wait} сек.` : 'Слишком много попыток. Подождите немного.'
  }
  return 'Не удалось подтвердить почту. Попробуйте ещё раз.'
}

function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate()
  const { search } = useLocation()

  async function authenticate(credentials: Record<string, string>, signal: AbortSignal): Promise<AuthResult> {
    const response = await fetch(`/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(credentials),
      signal,
    })
    const body: { detail?: unknown; email_hint?: unknown } | null = await response.clone().json().catch(() => null)
    const unverified = response.status === 403 && body?.detail === 'email_not_verified'
    if (unverified || (response.ok && mode === 'register')) {
      return { kind: 'verify', emailHint: typeof body?.email_hint === 'string' ? body.email_hint : 'вашу почту' }
    }
    return response.ok ? { kind: 'ok' } : { kind: 'error', message: await getAuthError(response, mode) }
  }

  async function verifyEmail(identity: AuthIdentity, code: string, signal: AbortSignal) {
    const response = await fetch('/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ ...identity, code }),
      signal,
    })
    return response.ok ? undefined : getCodeError(response)
  }

  async function resendCode(identity: AuthIdentity) {
    try {
      const response = await fetch('/auth/resend-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(identity),
      })
      return response.ok
    } catch {
      return false
    }
  }

  function onSuccess(identity: string) {
    setAccountLabel(identity)
    void navigate(accountDestination(search), { replace: true })
  }

  return <PremiumAuth key={mode} mode={mode} onSubmit={authenticate} onSuccess={onSuccess} onVerify={verifyEmail} onResend={resendCode} />
}
