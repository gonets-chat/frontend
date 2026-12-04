import { Glass } from 'glisse'
import { ChevronLeft } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { settingsSections } from './settings-registry'
import './settings-page.css'

/** One page of the settings, opened from the menu. */
export function SettingsSectionPage() {
  const { section } = useParams()
  const entry = settingsSections.find(({ id }) => id === section)
  if (!entry) return <Navigate to="/settings" replace />
  const { Component } = entry

  return (
    <section className="settings" aria-labelledby="settings-title">
      <Glass variant="regular" className="settings__card settings__subhead">
        <Link className="settings__back" to="/settings" aria-label="Назад к настройкам"><ChevronLeft size={22} aria-hidden="true" /></Link>
        <h1 id="settings-title" className="m-0">{entry.title}</h1>
      </Glass>
      <Component />
    </section>
  )
}
