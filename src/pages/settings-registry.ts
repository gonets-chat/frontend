import { Bell, Gauge, KeyRound, Lock, Palette, UserRound } from 'lucide-react'
import type { ComponentType } from 'react'
import { AppearanceSection, EncryptionSection, InterfaceSection, NotificationsSection, ProfileSection, SecuritySection } from './settings-sections'

type Section = { id: string; title: string; hint: string; icon: typeof UserRound; Component: ComponentType }

/** The pages of the settings, in the order of the menu. */
export const settingsSections: Section[] = [
  { id: 'profile', title: 'Профиль', hint: 'Фото, имя, логин, о себе', icon: UserRound, Component: ProfileSection },
  { id: 'security', title: 'Безопасность', hint: 'Почта и пароль', icon: Lock, Component: SecuritySection },
  { id: 'encryption', title: 'Шифрование', hint: 'Сквозное шифрование сообщений', icon: KeyRound, Component: EncryptionSection },
  { id: 'notifications', title: 'Уведомления', hint: 'Сообщения и звук', icon: Bell, Component: NotificationsSection },
  { id: 'appearance', title: 'Оформление', hint: 'Тема, цвет, фон', icon: Palette, Component: AppearanceSection },
  { id: 'interface', title: 'Эффекты', hint: 'Лёгкий режим для слабых устройств', icon: Gauge, Component: InterfaceSection },
]
