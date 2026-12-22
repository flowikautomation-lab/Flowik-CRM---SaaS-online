// Synthesized notification chime via Web Audio API — zero external audio files, works offline.

const MUTE_KEY = 'flowik:notif-sound-muted'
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
 * Plays a crisp, pleasant dual-tone chime (C6 -> E6) when a new message notification arrives.
 */
export function playNotificationSound(force = false): void {
  if (!force && isNotificationSoundMuted()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const trigger = () => {
    try {
      const now = ctx.currentTime
      const notes = [
        { freq: 1046.5, start: 0, dur: 0.16, peak: 0.16 }, // C6
        { freq: 1318.5, start: 0.11, dur: 0.28, peak: 0.18 }, // E6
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
