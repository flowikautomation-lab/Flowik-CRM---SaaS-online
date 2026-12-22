chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true }).catch(() => undefined)

async function ensureOffscreen() {
  const existing = await chrome.offscreen.hasDocument?.()
  if (existing) return
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: [chrome.offscreen.Reason.USER_MEDIA],
    justification:
      'Capturar áudio da aba do Google Meet e microfone para transcrição em tempo real sem armazenar áudio.',
  })
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'FLOWIK_MEET_START_CAPTURE') {
    ;(async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
        if (!tab?.id) {
          sendResponse({ ok: false, error: 'Nenhuma aba ativa do Google Meet encontrada.' })
          return
        }
        await ensureOffscreen()
        const streamId = await new Promise<string>((resolve, reject) => {
          chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (id) => {
            if (chrome.runtime.lastError || !id) {
              reject(new Error(chrome.runtime.lastError?.message || 'tabCapture indisponível.'))
            } else {
              resolve(id)
            }
          })
        })
        await chrome.runtime.sendMessage({
          type: 'FLOWIK_OFFSCREEN_BEGIN',
          streamId,
          stt: msg.stt,
        })
        sendResponse({ ok: true })
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : 'Erro na captura.' })
      }
    })()
    return true
  }

  if (msg?.type === 'FLOWIK_MEET_PAUSE_CAPTURE' || msg?.type === 'FLOWIK_MEET_STOP_CAPTURE') {
    chrome.runtime.sendMessage({ type: msg.type }).catch(() => undefined)
    sendResponse({ ok: true })
    return true
  }
})
