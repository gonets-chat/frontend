import { useEffect, useRef } from 'react'
import type { ClipboardEvent, KeyboardEvent } from 'react'
import './otp-field.css'

/** A row of single-digit boxes for a code: typing moves ahead, backspace goes back, a pasted code fills them all. */
export function OtpField({ length = 6, value, onChange, invalid = false, disabled = false, label }: {
  length?: number
  value: string
  onChange: (value: string) => void
  invalid?: boolean
  disabled?: boolean
  label: string
}) {
  const slots = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length }, (_, index) => value[index] ?? '')

  // The first empty box is where typing goes: on mount and again after the code was cleared.
  useEffect(() => {
    if (!disabled && value.length < length) slots.current[value.length]?.focus()
  }, [disabled, length, value.length])

  function fill(from: number, text: string) {
    const typed = text.replace(/\D/g, '')
    if (!typed) return
    const next = (value.slice(0, from) + typed).slice(0, length)
    onChange(next)
    slots.current[Math.min(next.length, length - 1)]?.focus()
  }

  function press(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      event.preventDefault()
      if (digits[index]) onChange(value.slice(0, index) + value.slice(index + 1))
      else if (index > 0) {
        onChange(value.slice(0, index - 1) + value.slice(index))
        slots.current[index - 1]?.focus()
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      slots.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault()
      slots.current[index + 1]?.focus()
    }
  }

  function paste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const text = event.clipboardData.getData('text')
    // A whole code is always put in from the first box, whichever one was in focus.
    fill(text.replace(/\D/g, '').length >= length ? 0 : index, text)
  }

  return (
    <div className="otp" role="group" aria-label={label}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => { slots.current[index] = element }}
          className="otp__slot"
          value={digit}
          data-filled={digit ? '' : undefined}
          inputMode="numeric"
          // One code-autofill hint is enough: phones put the whole SMS code into the first box.
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Цифра ${index + 1} из ${length}`}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          onChange={(event) => {
            const text = event.currentTarget.value
            if (text === '') onChange(value.slice(0, index) + value.slice(index + 1))
            else fill(index, text)
          }}
          onKeyDown={(event) => press(index, event)}
          onPaste={(event) => paste(index, event)}
          onFocus={(event) => event.currentTarget.select()}
        />
      ))}
    </div>
  )
}
