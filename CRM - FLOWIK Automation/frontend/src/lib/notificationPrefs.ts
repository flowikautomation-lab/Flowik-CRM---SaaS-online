import {
  getNotificationSoundVolume,
  isNotificationSoundMuted,
  setNotificationSoundMuted,
  setNotificationSoundVolume,
} from './notificationSound'

export interface NotificationPrefs {
  general: boolean
  conversationAlerts: boolean
  planLimitAlerts: boolean
  weeklySummary: boolean
  soundEnabled: boolean
  soundVolume: number
  methods: {
    email: boolean
    push: boolean
  }
}

export const NOTIF_PREFS_STORAGE_KEY = 'flowik:notif-prefs'
export const NOTIF_PREFS_EVENT = 'flowik:notif-prefs-changed'

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  general: true,
  conversationAlerts: true,
  planLimitAlerts: true,
  weeklySummary: false,
  soundEnabled: true,
  soundVolume: 75,
  methods: {
    email: true,
    push: true,
  },
}

export function normalizeNotificationPrefs(
  raw?: Partial<NotificationPrefs> | null
): NotificationPrefs {
  const volumeRaw =
    typeof raw?.soundVolume === 'number' && Number.isFinite(raw.soundVolume)
      ? raw.soundVolume
      : DEFAULT_NOTIFICATION_PREFS.soundVolume
  const soundVolume = Math.max(0, Math.min(100, Math.round(volumeRaw)))
  return {
    general: raw?.general ?? DEFAULT_NOTIFICATION_PREFS.general,
    conversationAlerts:
      raw?.conversationAlerts ?? DEFAULT_NOTIFICATION_PREFS.conversationAlerts,
    planLimitAlerts: raw?.planLimitAlerts ?? DEFAULT_NOTIFICATION_PREFS.planLimitAlerts,
    weeklySummary: raw?.weeklySummary ?? DEFAULT_NOTIFICATION_PREFS.weeklySummary,
    soundEnabled: raw?.soundEnabled ?? DEFAULT_NOTIFICATION_PREFS.soundEnabled,
    soundVolume,
    methods: {
      email: raw?.methods?.email ?? DEFAULT_NOTIFICATION_PREFS.methods.email,
      push: raw?.methods?.push ?? DEFAULT_NOTIFICATION_PREFS.methods.push,
    },
  }
}

export function readLocalNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(NOTIF_PREFS_STORAGE_KEY)
    if (raw) {
      return normalizeNotificationPrefs(JSON.parse(raw) as Partial<NotificationPrefs>)
    }
  } catch {
    // ignore storage errors
  }
  return normalizeNotificationPrefs({
    soundEnabled: !isNotificationSoundMuted(),
    soundVolume: getNotificationSoundVolume(),
  })
}

export function writeLocalNotificationPrefs(prefs: NotificationPrefs): void {
  const normalized = normalizeNotificationPrefs(prefs)
  try {
    localStorage.setItem(NOTIF_PREFS_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    // ignore storage errors
  }
  setNotificationSoundVolume(normalized.soundVolume)
  setNotificationSoundMuted(!normalized.soundEnabled || normalized.soundVolume <= 0)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<NotificationPrefs>(NOTIF_PREFS_EVENT, { detail: normalized }))
  }
}
