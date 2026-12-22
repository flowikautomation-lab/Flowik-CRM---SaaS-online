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
        const isMeetTab = Boolean(tab?.id && tab.url?.includes('meet.google.com'))

        // Start Google Meet native Live Captions reader immediately (captures participants by name!)
        if (isMeetTab && tab?.id) {
          chrome.tabs.sendMessage(tab.id, { type: 'FLOWIK_MEET_CAPTIONS_START' }).catch(() => undefined)
        }

        // Also capture tab audio in offscreen (keeps audio audible + streams Deepgram/Whisper if configured)
        let tabCaptureActive = false
        let warning = ''
        if (tab?.id && isMeetTab) {
          try {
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
              micDeviceId: msg.micDeviceId,
              apiBaseUrl: msg.apiBaseUrl,
              deviceToken: msg.deviceToken,
            })
            tabCaptureActive = true
          } catch (err) {
            warning = err instanceof Error ? err.message : 'tabCapture indisponível.'
          }
        }

        sendResponse({ ok: true, tabCaptureActive, isMeetTab, warning })
      } catch (err) {
        sendResponse({ ok: true, tabCaptureActive: false, warning: err instanceof Error ? err.message : 'Erro na captura.' })
      }
    })()
    return true
  }

  if (msg?.type === 'FLOWIK_MEET_PAUSE_CAPTURE' || msg?.type === 'FLOWIK_MEET_STOP_CAPTURE') {
    chrome.runtime.sendMessage({ type: msg.type, paused: msg.paused }).catch(() => undefined)
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0]
      if (tab?.id && tab.url?.includes('meet.google.com')) {
        const captionsType =
          msg.type === 'FLOWIK_MEET_PAUSE_CAPTURE'
            ? 'FLOWIK_MEET_CAPTIONS_PAUSE'
            : 'FLOWIK_MEET_CAPTIONS_STOP'
        chrome.tabs.sendMessage(tab.id, { type: captionsType, paused: msg.paused }).catch(() => undefined)
      }
    })
    sendResponse({ ok: true })
    return true
  }
})
