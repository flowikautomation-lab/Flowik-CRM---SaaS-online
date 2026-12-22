// Google Meet Live Captions reader — captures other participants' speech with speaker names
// at zero latency and zero API cost, even when no external STT key is configured.

let active = false
let paused = false
let observer: MutationObserver | null = null
let pollTimer: number | null = null
const pendingByKey = new Map<string, { speaker: string; text: string; timer: number }>()
const lastEmittedByKey = new Map<string, string>()

function clean(raw: string | null | undefined): string {
  return (raw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim()
}

function isSelfSpeaker(name: string): boolean {
  const n = name.trim().toLowerCase()
  return n === 'você' || n === 'voce' || n === 'you'
}

function tryEnableCaptions(): boolean {
  const alreadyOn = document.querySelector(
    'button[aria-label*="Desativar legendas" i], button[aria-label*="Turn off captions" i], button[jsname="r8qRAd"][aria-pressed="true"]'
  )
  if (alreadyOn) return true

  const offBtn = document.querySelector(
    'button[aria-label*="Ativar legendas" i], button[aria-label*="Turn on captions" i], button[jsname="r8qRAd"][aria-pressed="false"]'
  ) as HTMLButtonElement | null

  if (offBtn) {
    offBtn.click()
    return true
  }
  return false
}

function findCaptionContainer(): Element | null {
  return (
    document.querySelector('div[role="region"][aria-label*="Legenda" i]') ||
    document.querySelector('div[role="region"][aria-label*="Caption" i]') ||
    document.querySelector('.a4cQT') ||
    document.querySelector('div[jsname="dsyhDe"]') ||
    null
  )
}

function extractEntries(container: Element): Array<{ key: string; speaker: string; text: string }> {
  const entries: Array<{ key: string; speaker: string; text: string }> = []

  // Modern Meet layout blocks
  const blocks = container.querySelectorAll('.nMcdL, .TBMuR, div[jsname="YSxPC"]')
  if (blocks.length > 0) {
    blocks.forEach((block, idx) => {
      const speakerEl = block.querySelector('.NWpY1d, .KcIKyf, .zs7s8d, .jxFHg')
      const textEl = block.querySelector('.ygicle, .VbkSUe, .CNusmb, .bh44bd, span[jsname="tgaKEf"], .iTTPOb')
      const speaker = clean(speakerEl?.textContent) || 'Participantes'
      const text = clean(textEl?.textContent)
      if (text && text.length >= 2) {
        entries.push({ key: `${idx}:${speaker}`, speaker, text })
      }
    })
    return entries
  }

  // Fallback for alternate DOM revisions
  const textNodes = container.querySelectorAll('.iTTPOb, span[jsname="tgaKEf"], .VbkSUe')
  textNodes.forEach((node, idx) => {
    const text = clean(node.textContent)
    if (text && text.length >= 2) {
      const speakerEl = node.parentElement?.querySelector('.zs7s8d, .KcIKyf, .NWpY1d')
      entries.push({ key: `f:${idx}`, speaker: clean(speakerEl?.textContent) || 'Participantes', text })
    }
  })
  return entries
}

function scheduleEmit(entry: { key: string; speaker: string; text: string }) {
  if (!active || paused) return
  if (isSelfSpeaker(entry.speaker)) return // Local microphone handles "Você"

  const prev = lastEmittedByKey.get(entry.key) || ''
  if (entry.text === prev) return

  const existing = pendingByKey.get(entry.key)
  if (existing) {
    window.clearTimeout(existing.timer)
  }

  const timer = window.setTimeout(() => {
    pendingByKey.delete(entry.key)
    const last = lastEmittedByKey.get(entry.key) || ''
    let delta = entry.text
    if (last && entry.text.startsWith(last)) {
      delta = entry.text.slice(last.length).trim()
    } else if (last && last.length > 0 && entry.text === last) {
      return
    }
    lastEmittedByKey.set(entry.key, entry.text)
    if (delta.length >= 2) {
      chrome.runtime
        .sendMessage({
          type: 'FLOWIK_MEET_TRANSCRIPT',
          speaker: entry.speaker === 'Participantes' ? 'Participantes' : entry.speaker,
          source: 'meet_captions',
          text: delta,
          ts: new Date().toISOString(),
        })
        .catch(() => undefined)
    }
  }, 1100)

  pendingByKey.set(entry.key, { speaker: entry.speaker, text: entry.text, timer })
}

function scanCaptions() {
  if (!active || paused) return
  const container = findCaptionContainer()
  if (!container) return
  const entries = extractEntries(container)
  for (const entry of entries) {
    scheduleEmit(entry)
  }
}

function startCaptions() {
  if (active) {
    paused = false
    return
  }
  active = true
  paused = false
  lastEmittedByKey.clear()

  const enabled = tryEnableCaptions()
  chrome.runtime
    .sendMessage({
      type: 'FLOWIK_MEET_CAPTIONS_STATUS',
      active: true,
      autoClicked: enabled,
    })
    .catch(() => undefined)

  observer = new MutationObserver(() => scanCaptions())
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  pollTimer = window.setInterval(scanCaptions, 600)
}

function stopCaptions() {
  active = false
  paused = false
  observer?.disconnect()
  observer = null
  if (pollTimer !== null) {
    window.clearInterval(pollTimer)
    pollTimer = null
  }
  for (const p of pendingByKey.values()) {
    window.clearTimeout(p.timer)
  }
  pendingByKey.clear()
  lastEmittedByKey.clear()
  chrome.runtime
    .sendMessage({ type: 'FLOWIK_MEET_CAPTIONS_STATUS', active: false })
    .catch(() => undefined)
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'FLOWIK_MEET_CAPTIONS_START') {
    startCaptions()
    sendResponse({ ok: true })
  } else if (msg?.type === 'FLOWIK_MEET_CAPTIONS_PAUSE') {
    paused = Boolean(msg.paused)
    sendResponse({ ok: true })
  } else if (msg?.type === 'FLOWIK_MEET_CAPTIONS_STOP') {
    stopCaptions()
    sendResponse({ ok: true })
  }
  return true
})
