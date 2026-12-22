// Synthesized notification chime via Web Audio API — zero external audio files, works offline.

const MUTE_KEY = 'flowik:notif-sound-muted'
const VOLUME_KEY = 'flowik:notif-sound-volume'
const DEFAULT_VOLUME = 75
let sharedAudioCtx: AudioContext | null = null
let unlockAttached = false

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor()
  }
  return sharedAudioCtx
}

export function isNotificationSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setNotificationSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, String(muted))
  } catch {
    // ignore storage errors
  }
}

export function getNotificationSoundVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY)
    if (raw === null) return DEFAULT_VOLUME
    const parsed = Number(raw)
    if (!Number.isFinite(parsed)) return DEFAULT_VOLUME
    return Math.max(0, Math.min(100, Math.round(parsed)))
  } catch {
    return DEFAULT_VOLUME
  }
}

export function setNotificationSoundVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)))
  try {
    localStorage.setItem(VOLUME_KEY, String(clamped))
  } catch {
    // ignore storage errors
  }
}

export function unlockNotificationAudio(): void {
  if (typeof window === 'undefined' || unlockAttached) return
  unlockAttached = true

  const resumeOnce = () => {
    const ctx = getAudioContext()
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined)
    }
    window.removeEventListener('pointerdown', resumeOnce)
    window.removeEventListener('keydown', resumeOnce)
  }

  window.addEventListener('pointerdown', resumeOnce, { passive: true })
  window.addEventListener('keydown', resumeOnce, { passive: true })
}

/**
 * Plays a crisp, pleasant dual-tone chime (C6 -> E6) when a new message notification arrives,
 * scaled cleanly by the user's configured notification sound volume (0..100).
 */
export function playNotificationSound(force = false, volumeOverride?: number): void {
  if (!force && isNotificationSoundMuted()) return
  const effectiveVolume =
    typeof volumeOverride === 'number' && Number.isFinite(volumeOverride)
      ? Math.max(0, Math.min(100, volumeOverride))
      : getNotificationSoundVolume()
  if (effectiveVolume <= 0) return

  const ctx = getAudioContext()
  if (!ctx) return

  const gainScale = effectiveVolume / 100

  const trigger = () => {
    try {
      const now = ctx.currentTime
      const notes = [
        { freq: 1046.5, start: 0, dur: 0.16, peak: Math.max(0.0005, 0.22 * gainScale) }, // C6
        { freq: 1318.5, start: 0.11, dur: 0.28, peak: Math.max(0.0005, 0.26 * gainScale) }, // E6
      ]

      for (const n of notes) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(n.freq, now + n.start)

        gain.gain.setValueAtTime(0.0001, now + n.start)
        gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.015)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur)

        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now + n.start)
        osc.stop(now + n.start + n.dur + 0.02)
      }
    } catch {
      // ignore playback restrictions
    }
  }

  if (ctx.state === 'suspended') {
    void ctx.resume().then(trigger).catch(() => undefined)
  } else {
    trigger()
  }
}
