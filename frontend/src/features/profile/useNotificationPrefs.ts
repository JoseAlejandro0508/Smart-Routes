// Preferencias de notificación persistidas en localStorage.
import { useState } from 'react'

const NOTIFICATIONS_KEY = 'smart-routes.notifications'

export interface NotificationPrefs {
  email: boolean
  routes: boolean
  reports: boolean
}

const DEFAULTS: NotificationPrefs = { email: true, routes: true, reports: false }

function loadNotifications(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_KEY)
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) }
  } catch {
    // Preferencias corruptas → valores por defecto.
  }
  return DEFAULTS
}

export function useNotificationPrefs() {
  const [notifications, setNotifications] = useState<NotificationPrefs>(loadNotifications)

  function toggleNotification(key: keyof NotificationPrefs) {
    setNotifications((current) => {
      const next = { ...current, [key]: !current[key] }
      localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next))
      return next
    })
  }

  return { notifications, toggleNotification }
}
