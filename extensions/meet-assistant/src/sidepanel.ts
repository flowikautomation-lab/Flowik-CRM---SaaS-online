import '../../shared/styles.css'
import {
  callExtensionApi,
  clearAuth,
  loadAuth,
  type StoredDeviceAuth,
} from '../../shared/api'
import { renderPairingScreen } from '../../shared/ui'

interface TranscriptLine {
  speaker: string
  text: string
  ts: string
  source?: string
}

interface CrmContact {
  id: string
  nome: string | null
  telefone: string | null
  empresa: string | null
}

interface ObjectionCard {
  categoria: string
  trecho_detectado: string
  respostas_sugeridas: string[]
  pergunta_avanco: string
}

interface SpeechRecResultItem {
  0: { transcript: string }
  isFinal: boolean
}

interface SpeechRecEvent {
  resultIndex: number
  results: ArrayLike<SpeechRecResultItem>
}

interface BrowserSpeechRecognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((ev: SpeechRecEvent) => void) | null
  onerror: ((ev: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecCtor = new () => BrowserSpeechRecognition

const SLUG = 'meet_assistant' as const
const MIC_PREF_KEY = 'flowik_meet_mic_device_id'
const LOCAL_OBJECTION_REGEX =
  /\b(caro|preço|preco|valor|orçamento|orcamento|desconto|barato|investimento|prazo|tempo|demora|urgente|rápido|rapido|entrega|concorrente|outra empresa|já uso|ja uso|outra proposta|cotação|cotacao|comparando|confiança|confianca|garantia|medo|risco|funciona mesmo|referência|referencia|vou pensar|pensar melhor|depois te aviso|conversar com|sócio|socio|diretoria|mais tarde)\b/i

const app = document.getElementById('app')!
let currentAuth: StoredDeviceAuth | null = null
let contacts: CrmContact[] = []
let selectedContactId = ''
let selectedMicId = ''
let audioDevices: MediaDeviceInfo[] = []
let micPermissionState: 'unknown' | 'granted' | 'denied' = 'unknown'

let meetingId = ''
let startedAtMs = 0
let transcript: TranscriptLine[] = []
let interimText = ''
let isRecording = false
let paused = false
let captionsActive = false
let lastSuggestMs = 0

// Local mic & speech recognition handles
let micStream: MediaStream | null = null
let vuCtx: AudioContext | null = null
let vuRaf: number | null = null
let speechRec: BrowserSpeechRecognition | null = null

// Live DOM refs
let liveRefs: {
  box?: HTMLDivElement
  interim?: HTMLParagraphElement
  sugSlot?: HTMLDivElement
  vuFill?: HTMLDivElement
  captionsBadge?: HTMLSpanElement
  micStatus?: HTMLParagraphElement
} = {}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function getSpeechRecCtor(): SpeechRecCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor
    webkitSpeechRecognition?: SpeechRecCtor
  }
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

async function loadMicPref() {
  const stored = await chrome.storage.local.get(MIC_PREF_KEY)
  if (typeof stored[MIC_PREF_KEY] === 'string') {
    selectedMicId = stored[MIC_PREF_KEY] as string
  }
}

async function saveMicPref(id: string) {
  selectedMicId = id
  await chrome.storage.local.set({ [MIC_PREF_KEY]: id })
}

async function refreshAudioDevices(promptIfNeeded = false) {
  if (!navigator.mediaDevices?.enumerateDevices) return
  if (promptIfNeeded) {
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true })
      probe.getTracks().forEach((t) => t.stop())
      micPermissionState = 'granted'
    } catch {
      micPermissionState = 'denied'
      // Open dedicated extension tab where Chrome always shows the Allow Microphone prompt
      const url = chrome.runtime.getURL('permissions.html')
      void chrome.tabs.create({ url })
      return
    }
  }

  const all = await navigator.mediaDevices.enumerateDevices()
  audioDevices = all.filter((d) => d.kind === 'audioinput')
  if (audioDevices.some((d) => d.label && d.label.trim().length > 0)) {
    micPermissionState = 'granted'
  }
  if (
    selectedMicId &&
    !audioDevices.some((d) => d.deviceId === selectedMicId)
  ) {
    selectedMicId = ''
  }
}

function formatMicLabel(device: MediaDeviceInfo, idx: number): string {
  if (device.label && device.label.trim()) return device.label.trim()
  if (device.deviceId === 'default') return 'Microfone padrão do sistema'
  return `Microfone ${idx + 1} (interno/externo)`
}

function startVuMeter(stream: MediaStream) {
  stopVuMeter()
  try {
    vuCtx = new AudioContext()
    const source = vuCtx.createMediaStreamSource(stream)
    const analyser = vuCtx.createAnalyser()
    analyser.fftSize = 256
    source.connect(analyser)
    const data = new Uint8Array(analyser.frequencyBinCount)

    const tick = () => {
      if (!isRecording) return
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128
        sum += v * v
      }
      const rms = Math.sqrt(sum / data.length)
      const pct = Math.min(100, Math.round(rms * 380))
      if (liveRefs.vuFill) {
        liveRefs.vuFill.style.width = `${paused ? 0 : pct}%`
      }
      vuRaf = window.requestAnimationFrame(tick)
    }
    tick()
  } catch {
    // ignore VU meter failure
  }
}

function stopVuMeter() {
  if (vuRaf !== null) {
    window.cancelAnimationFrame(vuRaf)
    vuRaf = null
  }
  if (vuCtx) {
    void vuCtx.close().catch(() => undefined)
    vuCtx = null
  }
}

async function startLocalMicAndSpeech() {
  stopLocalMicAndSpeech()

  // 1) Open selected microphone (internal or external) for VU meter & ensuring active input
  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: selectedMicId ? { exact: selectedMicId } : undefined,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    })
    micPermissionState = 'granted'
    startVuMeter(micStream)
    if (liveRefs.micStatus) {
      const trackLabel = micStream.getAudioTracks()[0]?.label || 'Microfone ativo'
      liveRefs.micStatus.textContent = `Captando: ${trackLabel}`
    }
  } catch {
    micPermissionState = 'denied'
    if (liveRefs.micStatus) {
      liveRefs.micStatus.textContent = 'Microfone bloqueado. Clique em "Permitir Microfone".'
    }
  }

  // 2) Start instant browser SpeechRecognition in PT-BR for "Você"
  const Ctor = getSpeechRecCtor()
  if (!Ctor) {
    if (liveRefs.micStatus) {
      liveRefs.micStatus.textContent += ' (Web Speech indisponível neste navegador).'
    }
    return
  }

  const startRecInstance = () => {
    if (!isRecording || paused) return
    const rec = new Ctor()
    rec.lang = 'pt-BR'
    rec.continuous = true
    rec.interimResults = true

    rec.onresult = (ev) => {
      if (paused) return
      let partial = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i]
        const txt = (res[0]?.transcript || '').trim()
        if (!txt) continue
        if (res.isFinal) {
          interimText = ''
          renderTranscriptBox()
          pushTranscriptLine('Você', txt, 'speech_api')
        } else {
          partial += `${txt} `
        }
      }
      interimText = partial.trim()
      if (liveRefs.interim) {
        liveRefs.interim.textContent = interimText ? `Você (ao vivo): ${interimText}` : ''
      }
    }

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        micPermissionState = 'denied'
        if (liveRefs.micStatus) {
          liveRefs.micStatus.textContent = 'Permissão de microfone negada. Clique em Permitir Microfone.'
        }
      }
    }

    rec.onend = () => {
      if (isRecording && !paused && speechRec === rec) {
        window.setTimeout(() => {
          if (isRecording && !paused) startRecInstance()
        }, 250)
      }
    }

    speechRec = rec
    try {
      rec.start()
    } catch {
      // ignore already-started error
    }
  }

  startRecInstance()
}

function stopLocalMicAndSpeech() {
  if (speechRec) {
    const old = speechRec
    speechRec = null
    try {
      old.onend = null
      old.stop()
    } catch {
      // ignore
    }
  }
  stopVuMeter()
  micStream?.getTracks().forEach((t) => t.stop())
  micStream = null
}

function renderTranscriptBox() {
  if (!liveRefs.box) return
  if (transcript.length === 0) {
    liveRefs.box.innerHTML = '<p class="subtitle">Ouvindo microfone e legendas da reunião...</p>'
    return
  }
  liveRefs.box.innerHTML = transcript
    .slice(-120)
    .map((l) => {
      const isMe = l.speaker === 'Você'
      const color = isMe ? '#40c4aa' : '#93c5fd'
      return `
      <div style="font-size:12px;line-height:1.4;">
        <strong style="color:${color}">${escapeHtml(l.speaker)}:</strong>
        <span>${escapeHtml(l.text)}</span>
      </div>`
    })
    .join('')
  liveRefs.box.scrollTop = liveRefs.box.scrollHeight
}

function maybeFetchSuggestion(text: string) {
  if (!currentAuth || !LOCAL_OBJECTION_REGEX.test(text)) return
  const now = Date.now()
  if (now - lastSuggestMs < 4000) return
  lastSuggestMs = now

  // Non-blocking background call (zero UI lag!)
  void callExtensionApi<{ card?: ObjectionCard | null }>(
    currentAuth.apiBaseUrl,
    'meet-suggest',
    {
      method: 'POST',
      token: currentAuth.deviceToken,
      body: {
        meeting_id: meetingId,
        contact_id: selectedContactId || null,
        falas: transcript.slice(-40),
        ultimo_trecho: text,
      },
    }
  ).then((sug) => {
    if (sug.ok && sug.data.card && liveRefs.sugSlot) {
      const c = sug.data.card
      liveRefs.sugSlot.innerHTML = `
        <div class="card" style="border-color:rgba(64,196,170,0.45);">
          <p class="label">Objeção detectada: ${escapeHtml(c.categoria)}</p>
          <p class="subtitle">“${escapeHtml(c.trecho_detectado)}”</p>
          ${c.respostas_sugeridas.map((r) => `<div style="font-size:12px;">• ${escapeHtml(r)}</div>`).join('')}
          <div style="font-size:12px;color:#40c4aa;"><strong>Pergunta para avançar:</strong> ${escapeHtml(c.pergunta_avanco)}</div>
        </div>
      `
    }
  })
}

function pushTranscriptLine(speaker: string, text: string, source?: string) {
  const clean = text.trim()
  if (!clean) return
  // Simple de-dup for identical consecutive line
  const last = transcript[transcript.length - 1]
  if (last && last.speaker === speaker && last.text === clean) return

  transcript.push({ speaker, text: clean, ts: new Date().toISOString(), source })
  renderTranscriptBox()
  maybeFetchSuggestion(clean)
}

// Single global message listener (registered once at module scope)
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'FLOWIK_MEET_TRANSCRIPT') {
    if (!paused && isRecording) {
      pushTranscriptLine(msg.speaker || 'Participantes', String(msg.text || ''), msg.source)
    }
  } else if (msg?.type === 'FLOWIK_MEET_CAPTIONS_STATUS') {
    captionsActive = Boolean(msg.active)
    if (liveRefs.captionsBadge) {
      liveRefs.captionsBadge.textContent = captionsActive ? 'Legendas OK' : 'Sem legendas'
      liveRefs.captionsBadge.className = captionsActive ? 'badge badge-ok' : 'badge'
    }
  } else if (msg?.type === 'FLOWIK_MEET_MIC_GRANTED') {
    micPermissionState = 'granted'
    void refreshAudioDevices(false).then(() => {
      if (!isRecording) renderPreMeeting()
    })
  }
})

navigator.mediaDevices?.addEventListener?.('devicechange', () => {
  void refreshAudioDevices(false).then(() => {
    if (!isRecording) renderPreMeeting()
  })
})

function loadContactsInBackground() {
  if (!currentAuth) return
  void callExtensionApi<{ contacts?: CrmContact[] }>(
    currentAuth.apiBaseUrl,
    'meet-stt-token',
    { method: 'GET', token: currentAuth.deviceToken }
  ).then((res) => {
    if (res.status === 401) {
      void clearAuth(SLUG).then(() => {
        currentAuth = null
        void boot()
      })
      return
    }
    if (res.ok && Array.isArray(res.data.contacts)) {
      contacts = res.data.contacts
      const sel = app.querySelector('#contact-sel') as HTMLSelectElement | null
      if (sel && !isRecording) {
        const currentVal = sel.value
        sel.innerHTML = `
          <option value="">Sem contato vinculado</option>
          ${contacts
            .map(
              (c) =>
                `<option value="${escapeHtml(c.id)}" ${c.id === currentVal ? 'selected' : ''}>${escapeHtml(c.nome || c.telefone || 'Contato')} ${c.empresa ? `(${escapeHtml(c.empresa)})` : ''}</option>`
            )
            .join('')}
        `
      }
    }
  })
}

function renderPreMeeting() {
  if (!currentAuth) return
  liveRefs = {}
  app.innerHTML = `
    <div class="panel">
      <div class="row-between">
        <div>
          <p class="title">Assistente de Reuniões</p>
          <p class="subtitle">${escapeHtml(currentAuth.tenantName)}</p>
        </div>
        <span class="badge badge-ok">Online</span>
      </div>

      <div class="card">
        <div class="row-between">
          <label class="label" for="mic-sel">Microfone (interno / externo)</label>
          <button id="refresh-mic" class="btn btn-secondary" type="button" style="padding:3px 8px;font-size:11px;">
            ${micPermissionState === 'granted' ? '↻ Atualizar' : 'Permitir Microfone'}
          </button>
        </div>
        <select id="mic-sel" class="select">
          <option value="">Microfone padrão do sistema</option>
          ${audioDevices
            .filter((d) => d.deviceId !== 'default')
            .map(
              (d, idx) =>
                `<option value="${escapeHtml(d.deviceId)}" ${d.deviceId === selectedMicId ? 'selected' : ''}>${escapeHtml(formatMicLabel(d, idx))}</option>`
            )
            .join('')}
        </select>
        <p class="subtitle">
          ${micPermissionState === 'granted' ? 'Microfone liberado. Selecione seu fone, USB ou microfone interno.' : 'Clique em "Permitir Microfone" na primeira vez para listar todos os microfones internos e externos.'}
        </p>

        <label class="label" for="contact-sel">Contato / Lead do CRM (opcional)</label>
        <select id="contact-sel" class="select">
          <option value="">Sem contato vinculado</option>
          ${contacts
            .map(
              (c) =>
                `<option value="${escapeHtml(c.id)}" ${c.id === selectedContactId ? 'selected' : ''}>${escapeHtml(c.nome || c.telefone || 'Contato')} ${c.empresa ? `(${escapeHtml(c.empresa)})` : ''}</option>`
            )
            .join('')}
        </select>

        <div id="pre-error" class="error-msg" style="display:none"></div>
        <button id="start-btn" class="btn btn-accent" type="button">Iniciar Gravação / Transcrição</button>
      </div>

      <p class="subtitle">Captura automática: sua voz (microfone selecionado) + fala dos participantes (legendas do Google Meet em tempo real).</p>
      <button id="disconnect-btn" class="btn btn-secondary" type="button">Desconectar dispositivo</button>
    </div>
  `

  const micSel = app.querySelector('#mic-sel') as HTMLSelectElement
  const refreshMicBtn = app.querySelector('#refresh-mic') as HTMLButtonElement
  const sel = app.querySelector('#contact-sel') as HTMLSelectElement
  const startBtn = app.querySelector('#start-btn') as HTMLButtonElement
  const errEl = app.querySelector('#pre-error') as HTMLDivElement
  const discBtn = app.querySelector('#disconnect-btn') as HTMLButtonElement

  micSel.addEventListener('change', () => {
    void saveMicPref(micSel.value)
  })

  refreshMicBtn.addEventListener('click', () => {
    void refreshAudioDevices(true).then(() => renderPreMeeting())
  })

  startBtn.addEventListener('click', async () => {
    if (!currentAuth) return
    selectedContactId = sel.value
    errEl.style.display = 'none'
    startBtn.disabled = true

    isRecording = true
    paused = false
    transcript = []
    interimText = ''
    startedAtMs = Date.now()

    // Open Live UI instantaneously — zero waiting!
    renderLive()
    void startLocalMicAndSpeech()

    // Start meeting record + Google Meet Captions + offscreen tab capture in background
    void (async () => {
      try {
        const res = await callExtensionApi<{
          meeting?: { id: string }
          stt?: { provider?: string; token?: string | null; ws_url?: string | null; whisper_available?: boolean }
        }>(currentAuth!.apiBaseUrl, 'meet-stt-token', {
          method: 'POST',
          token: currentAuth!.deviceToken,
          body: {
            contact_id: selectedContactId || null,
            participantes_avisados: true,
            estimated_minutes: 15,
          },
        })
        if (res.ok && res.data.meeting?.id) {
          meetingId = res.data.meeting.id
        }
        await chrome.runtime.sendMessage({
          type: 'FLOWIK_MEET_START_CAPTURE',
          stt: res.data?.stt,
          micDeviceId: selectedMicId || undefined,
          apiBaseUrl: currentAuth!.apiBaseUrl,
          deviceToken: currentAuth!.deviceToken,
        })
      } catch {
        // Keep local mic + Web Speech running even if server call fails transiently
      }
    })()
  })

  discBtn.addEventListener('click', async () => {
    await clearAuth(SLUG)
    currentAuth = null
    await boot()
  })
}

function renderLive() {
  app.innerHTML = `
    <div class="panel">
      <div class="row-between">
        <div class="row" style="gap:6px;">
          <span class="badge badge-live" id="rec-badge">● Ao vivo</span>
          <span class="badge ${captionsActive ? 'badge-ok' : ''}" id="captions-badge">
            ${captionsActive ? 'Legendas OK' : 'Aguardando Meet'}
          </span>
        </div>
        <div class="row">
          <button id="pause-btn" class="btn btn-secondary">Pausar</button>
          <button id="end-btn" class="btn btn-danger">Encerrar</button>
        </div>
      </div>

      <div class="card" style="gap:6px;">
        <div class="row-between">
          <span class="label">Microfone</span>
          <button id="allow-mic-live" class="btn btn-secondary" type="button" style="padding:2px 8px;font-size:10px;">
            Trocar / Permitir Mic
          </button>
        </div>
        <div class="vu-track"><div class="vu-fill" id="vu-fill"></div></div>
        <p class="subtitle" id="mic-status">Ativando microfone...</p>
      </div>

      <div id="suggestion-slot"></div>

      <div class="card">
        <p class="label">Transcrição em tempo real</p>
        <div id="transcript-box" style="max-height:260px;overflow:auto;display:flex;flex-direction:column;gap:6px;">
          <p class="subtitle">Ouvindo microfone e legendas da reunião...</p>
        </div>
        <p id="interim-line" class="interim-line" style="margin:0;min-height:16px;"></p>
        <div class="row">
          <input id="manual-line" class="input" type="text" placeholder="Adicionar nota ou fala manual..." />
          <button id="add-line" class="btn btn-secondary">OK</button>
        </div>
      </div>
    </div>
  `

  liveRefs = {
    box: app.querySelector('#transcript-box') as HTMLDivElement,
    interim: app.querySelector('#interim-line') as HTMLParagraphElement,
    sugSlot: app.querySelector('#suggestion-slot') as HTMLDivElement,
    vuFill: app.querySelector('#vu-fill') as HTMLDivElement,
    captionsBadge: app.querySelector('#captions-badge') as HTMLSpanElement,
    micStatus: app.querySelector('#mic-status') as HTMLParagraphElement,
  }

  const pauseBtn = app.querySelector('#pause-btn') as HTMLButtonElement
  const endBtn = app.querySelector('#end-btn') as HTMLButtonElement
  const recBadge = app.querySelector('#rec-badge') as HTMLSpanElement
  const manualInput = app.querySelector('#manual-line') as HTMLInputElement
  const addLineBtn = app.querySelector('#add-line') as HTMLButtonElement
  const allowMicLive = app.querySelector('#allow-mic-live') as HTMLButtonElement

  allowMicLive.addEventListener('click', () => {
    const url = chrome.runtime.getURL('permissions.html')
    void chrome.tabs.create({ url })
  })

  const submitManual = () => {
    const val = manualInput.value.trim()
    if (!val) return
    pushTranscriptLine('Participantes', val, 'manual')
    manualInput.value = ''
  }

  addLineBtn.addEventListener('click', submitManual)
  manualInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitManual()
  })

  pauseBtn.addEventListener('click', () => {
    paused = !paused
    pauseBtn.textContent = paused ? 'Retomar' : 'Pausar'
    recBadge.textContent = paused ? '❚❚ Pausado' : '● Ao vivo'
    if (paused) {
      stopLocalMicAndSpeech()
    } else {
      void startLocalMicAndSpeech()
    }
    chrome.runtime.sendMessage({ type: 'FLOWIK_MEET_PAUSE_CAPTURE', paused }).catch(() => undefined)
  })

  endBtn.addEventListener('click', async () => {
    endBtn.disabled = true
    isRecording = false
    paused = false
    stopLocalMicAndSpeech()
    chrome.runtime.sendMessage({ type: 'FLOWIK_MEET_STOP_CAPTURE' }).catch(() => undefined)
    await renderReportStep()
  })
}

async function renderReportStep(tipo: 'contraproposta' | 'briefing' = 'briefing') {
  if (!currentAuth) return
  app.innerHTML = `
    <div class="panel">
      <div class="card">
        <p class="title">Gerando relatório...</p>
        <p class="subtitle">Analisando ${transcript.length} falas registradas.</p>
      </div>
    </div>
  `
  const durSec = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000))
  const res = await callExtensionApi<{
    report?: {
      resumo: string
      temperatura_lead: string
      justificativa_temperatura: string
      rascunho_editavel: string
    }
  }>(currentAuth.apiBaseUrl, 'meet-report', {
    method: 'POST',
    token: currentAuth.deviceToken,
    body: {
      action: 'generate',
      meeting_id: meetingId,
      contact_id: selectedContactId || null,
      duracao_segundos: durSec,
      transcricao: transcript,
      tipo_rascunho: tipo,
    },
  })
  const r = res.data.report
  app.innerHTML = `
    <div class="panel">
      <div class="row-between">
        <p class="title">Relatório da Reunião</p>
        <span class="badge badge-ok">${escapeHtml(r?.temperatura_lead || 'morno')}</span>
      </div>
      <div class="card">
        <p class="subtitle">${escapeHtml(r?.resumo || 'Relatório gerado.')}</p>
        <p class="subtitle">${escapeHtml(r?.justificativa_temperatura || '')}</p>
        <div class="row">
          <button id="tpl-brief" class="btn btn-secondary" style="flex:1">Briefing</button>
          <button id="tpl-prop" class="btn btn-secondary" style="flex:1">Contraproposta</button>
        </div>
        <textarea id="draft-text" class="textarea" rows="8">${escapeHtml(r?.rascunho_editavel || '')}</textarea>
        <div class="row">
          <button id="copy-draft" class="btn btn-secondary" style="flex:1">Copiar</button>
          <button id="pdf-draft" class="btn btn-secondary" style="flex:1">Baixar PDF</button>
        </div>
        <button id="wa-draft" class="btn btn-accent">Enviar por WhatsApp</button>
        <button id="del-meeting" class="btn btn-danger">Excluir registro</button>
        <button id="new-meeting" class="btn btn-primary">Nova reunião</button>
      </div>
      <div id="rep-msg" class="subtitle"></div>
    </div>
  `
  const draftEl = app.querySelector('#draft-text') as HTMLTextAreaElement
  const msgEl = app.querySelector('#rep-msg') as HTMLDivElement
  app.querySelector('#tpl-brief')?.addEventListener('click', () => void renderReportStep('briefing'))
  app.querySelector('#tpl-prop')?.addEventListener('click', () => void renderReportStep('contraproposta'))
  app.querySelector('#copy-draft')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(draftEl.value)
    msgEl.textContent = 'Rascunho copiado!'
  })
  app.querySelector('#pdf-draft')?.addEventListener('click', () => window.print())
  app.querySelector('#wa-draft')?.addEventListener('click', async () => {
    if (!currentAuth) return
    const send = await callExtensionApi(currentAuth.apiBaseUrl, 'meet-report', {
      method: 'POST',
      token: currentAuth.deviceToken,
      body: {
        action: 'send_whatsapp',
        meeting_id: meetingId,
        contact_id: selectedContactId || null,
        rascunho_editavel: draftEl.value,
      },
    })
    msgEl.textContent = send.ok ? 'Enviado pelo WhatsApp!' : send.data.error || 'Erro ao enviar.'
  })
  app.querySelector('#del-meeting')?.addEventListener('click', async () => {
    if (!currentAuth) return
    if (meetingId) {
      await callExtensionApi(currentAuth.apiBaseUrl, 'meet-report', {
        method: 'POST',
        token: currentAuth.deviceToken,
        body: { action: 'delete_meeting', meeting_id: meetingId },
      })
    }
    meetingId = ''
    renderPreMeeting()
    loadContactsInBackground()
  })
  app.querySelector('#new-meeting')?.addEventListener('click', () => {
    meetingId = ''
    renderPreMeeting()
    loadContactsInBackground()
  })
}

async function boot() {
  await loadMicPref()
  await refreshAudioDevices(false)
  currentAuth = await loadAuth(SLUG)
  if (!currentAuth) {
    renderPairingScreen(app, {
      extensionSlug: SLUG,
      title: 'Assistente de Reuniões (Google Meet)',
      onPaired: (auth) => {
        currentAuth = auth
        renderPreMeeting()
        loadContactsInBackground()
      },
    })
    return
  }
  renderPreMeeting()
  loadContactsInBackground()
}

void boot()
