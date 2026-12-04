import { useState } from 'react'
import { Pause, Play } from 'lucide-react'
import './auth-crowd.css'

const pedestrians = ['tote', 'backpack', 'scarf', 'coat', 'stripes', 'satchel'] as const

export function AuthCrowd() {
  const [paused, setPaused] = useState(false)

  return (
    <>
      <div id="auth-crowd" className="auth-crowd" data-paused={paused || undefined} aria-hidden="true">
        {pedestrians.map((person) => (
          <div className="auth-crowd__walker" key={person} data-person={person}>
            <div className="auth-crowd__figure" />
          </div>
        ))}
      </div>
      <button
        className="auth-crowd__control"
        type="button"
        aria-label={paused ? 'Продолжить анимацию фона' : 'Приостановить анимацию фона'}
        title={paused ? 'Продолжить анимацию фона' : 'Приостановить анимацию фона'}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
      </button>
    </>
  )
}
