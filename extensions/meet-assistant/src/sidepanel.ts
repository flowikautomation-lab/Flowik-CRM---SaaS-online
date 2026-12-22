// REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO
import '../../shared/styles.css'
import {
  callExtensionApi,
  clearAuth,
  loadAuth,
  type StoredDeviceAuth,
  type TermDocument,
} from '../../shared/api'
import { renderPairingScreen, renderTermsScreen } from '../../shared/ui'

interface TranscriptLine {
  speaker: 'Você' | 'Participantes'
  text: string
  ts: string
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

const SLUG = 'meet_assistant' as const
const AVISO_PARTICIPANTES =
  'Aviso: esta reunião será transcrita e analisada por IA para apoiar nosso atendimento, sem gravação de áudio. Todos concordam?'

const app = document.getElementById('app')!
let currentAuth: StoredDeviceAuth | null = null
let contacts: CrmContact[] = []
let selectedContactId = ''
let meetingId = ''
let startedAtMs = 0
let transcript: TranscriptLine[] = []
let paused = false

async function boot() {
  currentAuth = await loadAuth(SLUG)
  if (!currentAuth) {
    renderPairingScreen(app, {
      extensionSlug: SLUG,
      title: 'Assistente de Reuniões (Google Meet)',
      onPaired: (auth) => {
        currentAuth = auth
        void verifyTermsAndStart()
      },
    })
    return
  }
  await verifyTermsAndStart()
}

async function verifyTermsAndStart() {
  if (!currentAuth) return
  const termRes = await callExtensionApi<{ term?: TermDocument; accepted?: boolean }>(
    currentAuth.apiBaseUrl,
    'extension-terms',
    { method: 'GET', token: currentAuth.deviceToken, query: { extension_slug: SLUG } }
  )
  if (termRes.status === 401) {
    await clearAuth(SLUG)
    currentAuth = null
    await boot()
    return
  }
  if (termRes.ok && termRes.data.term && !termRes.data.accepted) {
    renderTermsScreen(app, {
      auth: currentAuth,
      term: termRes.data.term,
      onAccepted: (updated) => {
        currentAuth = updated
        void loadContactsAndRenderPre()
      },
    })
    return
  }
  await loadContactsAndRenderPre()
}

async function loadContactsAndRenderPre() {
  if (!currentAuth) return
  const res = await callExtensionApi<{ contacts?: CrmContact[] }>(
    currentAuth.apiBaseUrl,
    'meet-stt-token',
    { method: 'GET', token: currentAuth.deviceToken }
  )
  contacts = res.data.contacts || []
  renderPreMeeting()
}

function renderPreMeeting() {
  if (!currentAuth) return
  app.innerHTML = `
    <div class="panel">
      <div class="row-between">
        <div>
          <p class="title">Assistente de Reuniões</p>
          <p class="subtitle">${currentAuth.tenantName}</p>
        </div>
        <span class="badge badge-ok">Conectada</span>
      </div>

      <div class="card">
        <label class="label" for="contact-sel">Contato / Lead do CRM</label>
        <select id="contact-sel" class="select">
          <option value="">Sem contato vinculado</option>
          ${contacts
            .map(
              (c) =>
                `<option value="${c.id}">${c.nome || c.telefone || 'Contato'} ${c.empresa ? `(${c.empresa})` : ''}</option>`
            )
            .join('')}
        </select>

        <button id="copy-notice" class="btn btn-secondary" type="button">Copiar aviso para o chat</button>

        <label class="checkbox-row">
          <input id="warned-check" type="checkbox" />
          <span>Avisei os participantes e todos concordaram com a transcrição por IA.</span>
        </label>

        <div id="pre-error" class="error-msg" style="display:none"></div>
        <button id="start-btn" class="btn btn-accent" type="button" disabled>Iniciar transcrição</button>
      </div>

      <p class="subtitle">Privacidade: nenhum áudio é armazenado. Apenas texto e relatório com exclusão a qualquer momento.</p>
      <button id="disconnect-btn" class="btn btn-secondary" type="button">Desconectar dispositivo</button>
    </div>
  `

  const sel = app.querySelector('#contact-sel') as HTMLSelectElement
  const copyBtn = app.querySelector('#copy-notice') as HTMLButtonElement
  const check = app.querySelector('#warned-check') as HTMLInputElement
  const startBtn = app.querySelector('#start-btn') as HTMLButtonElement
  const errEl = app.querySelector('#pre-error') as HTMLDivElement
  const discBtn = app.querySelector('#disconnect-btn') as HTMLButtonElement

  check.addEventListener('change', () => {
    startBtn.disabled = !check.checked
  })

  copyBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(AVISO_PARTICIPANTES)
    copyBtn.textContent = 'Aviso copiado!'
    setTimeout(() => {
      copyBtn.textContent = 'Copiar aviso para o chat'
    }, 1800)
  })

  startBtn.addEventListener('click', async () => {
    if (!currentAuth || !check.checked) return
    selectedContactId = sel.value
    errEl.style.display = 'none'
    startBtn.disabled = true
    try {
      const res = await callExtensionApi<{
        meeting?: { id: string }
        stt?: { provider?: string; token?: string | null; ws_url?: string | null }
      }>(currentAuth.apiBaseUrl, 'meet-stt-token', {
        method: 'POST',
        token: currentAuth.deviceToken,
        body: {
          contact_id: selectedContactId || null,
          participantes_avisados: true,
          estimated_minutes: 15,
        },
      })
      if (!res.ok || !res.data.meeting?.id) {
        throw new Error(res.data.error || 'Erro ao iniciar transcrição.')
      }
      meetingId = res.data.meeting.id
      startedAtMs = Date.now()
      transcript = []
      paused = false

      await chrome.runtime.sendMessage({
        type: 'FLOWIK_MEET_START_CAPTURE',
        stt: res.data.stt,
      })
      renderLive()
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : 'Erro ao iniciar.'
      errEl.style.display = 'block'
      startBtn.disabled = !check.checked
    }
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
        <span class="badge badge-live">● Transcrição ativa</span>
        <div class="row">
          <button id="pause-btn" class="btn btn-secondary">Pausar</button>
          <button id="end-btn" class="btn btn-danger">Encerrar</button>
        </div>
      </div>

      <div id="suggestion-slot"></div>

      <div class="card">
        <p class="label">Transcrição ao vivo</p>
        <div id="transcript-box" style="max-height:240px;overflow:auto;display:flex;flex-direction:column;gap:6px;">
          <p class="subtitle">Aguardando falas...</p>
        </div>
        <div class="row">
          <input id="manual-line" class="input" type="text" placeholder="Adicionar nota/objeção manual..." />
          <button id="add-line" class="btn btn-secondary">OK</button>
        </div>
      </div>
    </div>
  `

  const pauseBtn = app.querySelector('#pause-btn') as HTMLButtonElement
  const endBtn = app.querySelector('#end-btn') as HTMLButtonElement
  const box = app.querySelector('#transcript-box') as HTMLDivElement
  const sugSlot = app.querySelector('#suggestion-slot') as HTMLDivElement
  const manualInput = app.querySelector('#manual-line') as HTMLInputElement
  const addLineBtn = app.querySelector('#add-line') as HTMLButtonElement

  const pushLine = async (speaker: 'Você' | 'Participantes', text: string) => {
    if (!text.trim()) return
    transcript.push({ speaker, text: text.trim(), ts: new Date().toISOString() })
    box.innerHTML = transcript
      .map(
        (l) => `
      <div style="font-size:12px;">
        <strong style="color:${l.speaker === 'Você' ? '#40c4aa' : '#a4abb8'}">${l.speaker}:</strong>
        <span>${l.text}</span>
      </div>`
      )
      .join('')
    box.scrollTop = box.scrollHeight

    if (!currentAuth) return
    const sug = await callExtensionApi<{ card?: ObjectionCard | null }>(
      currentAuth.apiBaseUrl,
      'meet-suggest',
      {
        method: 'POST',
        token: currentAuth.deviceToken,
        body: {
          meeting_id: meetingId,
          contact_id: selectedContactId || null,
          falas: transcript,
          ultimo_trecho: text,
        },
      }
    )
    if (sug.ok && sug.data.card) {
      const c = sug.data.card
      sugSlot.innerHTML = `
        <div class="card" style="border-color:rgba(64,196,170,0.45);">
          <p class="label">Objeção detectada: ${c.categoria}</p>
          <p class="subtitle">“${c.trecho_detectado}”</p>
          ${c.respostas_sugeridas.map((r) => `<div style="font-size:12px;">• ${r}</div>`).join('')}
          <div style="font-size:12px;color:#40c4aa;"><strong>Pergunta para avançar:</strong> ${c.pergunta_avanco}</div>
        </div>
      `
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'FLOWIK_MEET_TRANSCRIPT') {
      void pushLine(msg.speaker, msg.text)
    }
  })

  addLineBtn.addEventListener('click', () => {
    void pushLine('Participantes', manualInput.value)
    manualInput.value = ''
  })

  pauseBtn.addEventListener('click', () => {
    paused = !paused
    pauseBtn.textContent = paused ? 'Retomar' : 'Pausar'
    chrome.runtime.sendMessage({ type: 'FLOWIK_MEET_PAUSE_CAPTURE', paused }).catch(() => undefined)
  })

  endBtn.addEventListener('click', async () => {
    endBtn.disabled = true
    chrome.runtime.sendMessage({ type: 'FLOWIK_MEET_STOP_CAPTURE' }).catch(() => undefined)
    await renderReportStep()
  })
}

async function renderReportStep(tipo: 'contraproposta' | 'briefing' = 'briefing') {
  if (!currentAuth) return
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
        <span class="badge badge-ok">${r?.temperatura_lead || 'morno'}</span>
      </div>
      <div class="card">
        <p class="subtitle">${r?.resumo || 'Relatório gerado.'}</p>
        <p class="subtitle">${r?.justificativa_temperatura || ''}</p>
        <div class="row">
          <button id="tpl-brief" class="btn btn-secondary" style="flex:1">Briefing</button>
          <button id="tpl-prop" class="btn btn-secondary" style="flex:1">Contraproposta</button>
        </div>
        <textarea id="draft-text" class="textarea" rows="8">${r?.rascunho_editavel || ''}</textarea>
        <div class="row">
          <button id="copy-draft" class="btn btn-secondary" style="flex:1">Copiar</button>
          <button id="pdf-draft" class="btn btn-secondary" style="flex:1">Baixar PDF</button>
        </div>
        <button id="wa-draft" class="btn btn-accent">Enviar por WhatsApp</button>
        <button id="del-meeting" class="btn btn-danger">Excluir reunião (LGPD)</button>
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
    await callExtensionApi(currentAuth.apiBaseUrl, 'meet-report', {
      method: 'POST',
      token: currentAuth.deviceToken,
      body: { action: 'delete_meeting', meeting_id: meetingId },
    })
    void loadContactsAndRenderPre()
  })
  app.querySelector('#new-meeting')?.addEventListener('click', () => void loadContactsAndRenderPre())
}

void boot()
