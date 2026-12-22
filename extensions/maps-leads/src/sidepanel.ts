import '../../shared/styles.css'
import {
  callExtensionApi,
  clearAuth,
  extractCityFromAddress,
  loadAuth,
  normalizePhoneE164,
  type StoredDeviceAuth,
} from '../../shared/api'
import { renderPairingScreen } from '../../shared/ui'

type LeadStatus =
  | 'extraido'
  | 'processando'
  | 'whatsapp_ok'
  | 'sem_whatsapp'
  | 'enviado'
  | 'ja_contatado'
  | 'erro'

interface ProspectLead {
  telefone: string
  nome: string
  categoria: string
  endereco: string
  site: string
  avaliacao: string
  url: string
  selected: boolean
  status: LeadStatus
  statusDetail?: string
}

interface MapsPrefs {
  template: string
  autoContact: boolean
  maxItems: number
}

const SLUG = 'maps_leads' as const
const PREFS_KEY = 'flowik_maps_prefs'
const DEFAULT_TEMPLATE =
  'Olá {nome}! Tudo bem? Vi o trabalho de vocês em {categoria} em {cidade} e queria compartilhar uma ideia rápida para aumentar o atendimento de vocês pelo WhatsApp. Posso te mandar por aqui?'

const app = document.getElementById('app')!
let currentAuth: StoredDeviceAuth | null = null
let leads: ProspectLead[] = []
let prefs: MapsPrefs = {
  template: DEFAULT_TEMPLATE,
  autoContact: true,
  maxItems: 1000,
}

let extracting = false
let autoWorkerRunning = false
let pendingAutoPhones: string[] = []
let totalSent = 0
let totalWhatsappOk = 0
let liveError = ''

// DOM refs updated on renderMain
let ui: {
  statusLine?: HTMLParagraphElement
  feedback?: HTMLDivElement
  btnStart?: HTMLButtonElement
  btnStop?: HTMLButtonElement
  btnSendSelected?: HTMLButtonElement
  metricExtracted?: HTMLSpanElement
  metricWa?: HTMLSpanElement
  metricSent?: HTMLSpanElement
  leadList?: HTMLDivElement
  leadCount?: HTMLSpanElement
  msgTpl?: HTMLTextAreaElement
  msgPreview?: HTMLParagraphElement
  autoToggle?: HTMLInputElement
  maxSelect?: HTMLSelectElement
  reviewCard?: HTMLDivElement
} = {}

async function loadPrefs() {
  const res = await chrome.storage.local.get(PREFS_KEY)
  const saved = res[PREFS_KEY] as Partial<MapsPrefs> | undefined
  if (saved) {
    prefs = {
      template: typeof saved.template === 'string' && saved.template.trim() ? saved.template : DEFAULT_TEMPLATE,
      autoContact: typeof saved.autoContact === 'boolean' ? saved.autoContact : true,
      maxItems: Number.isFinite(saved.maxItems) ? Number(saved.maxItems) : 1000,
    }
  }
}

async function savePrefs() {
  await chrome.storage.local.set({ [PREFS_KEY]: prefs })
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function renderPreviewText(template: string, lead?: ProspectLead): string {
  const sample = lead || {
    nome: 'Clínica Exemplo',
    endereco: 'Rua X, 123 - Curitiba - PR',
    categoria: 'Dentista',
  }
  const cidade = extractCityFromAddress(sample.endereco) || 'sua região'
  return template
    .replaceAll('{nome}', sample.nome || 'tudo bem')
    .replaceAll('{cidade}', cidade)
    .replaceAll('{categoria}', sample.categoria || 'seu segmento')
}

function showError(msg: string) {
  liveError = msg
  if (!ui.feedback) return
  if (!msg) {
    ui.feedback.style.display = 'none'
    return
  }
  ui.feedback.textContent = msg
  ui.feedback.style.display = 'block'
}

function updateMetrics() {
  totalWhatsappOk = leads.filter(
    (l) => l.status === 'whatsapp_ok' || l.status === 'enviado' || l.status === 'ja_contatado'
  ).length
  totalSent = leads.filter((l) => l.status === 'enviado').length
  if (ui.metricExtracted) ui.metricExtracted.textContent = String(leads.length)
  if (ui.metricWa) ui.metricWa.textContent = String(totalWhatsappOk)
  if (ui.metricSent) ui.metricSent.textContent = String(totalSent)
  if (ui.leadCount) ui.leadCount.textContent = String(leads.length)
  if (ui.reviewCard) ui.reviewCard.style.display = leads.length > 0 ? 'flex' : 'none'
}

function statusBadgeHtml(status: LeadStatus, detail?: string): string {
  switch (status) {
    case 'enviado':
      return '<span class="badge badge-ok">Enviado ✓</span>'
    case 'ja_contatado':
      return '<span class="badge">Já contatado</span>'
    case 'whatsapp_ok':
      return '<span class="badge badge-ok">WhatsApp OK</span>'
    case 'sem_whatsapp':
      return '<span class="badge">Sem WhatsApp</span>'
    case 'processando':
      return '<span class="badge badge-warn">Enviando...</span>'
    case 'erro':
      return `<span class="badge badge-live" title="${escapeHtml(detail || '')}">Erro</span>`
    default:
      return '<span class="badge">Na fila</span>'
  }
}

function paintLeads() {
  updateMetrics()
  if (ui.msgPreview && ui.msgTpl) {
    ui.msgPreview.textContent = `Prévia: ${renderPreviewText(ui.msgTpl.value, leads[0])}`
  }
  if (!ui.leadList) return
  const visible = leads.slice().reverse().slice(0, 120)
  ui.leadList.innerHTML = visible
    .map((l) => {
      const idx = leads.indexOf(l)
      return `
      <label class="lead-row">
        <input type="checkbox" data-idx="${idx}" ${l.selected ? 'checked' : ''} />
        <div style="min-width:0;flex:1;">
          <div class="lead-name">${escapeHtml(l.nome || l.telefone)}</div>
          <div class="subtitle">${escapeHtml(l.telefone)}${l.categoria ? ` · ${escapeHtml(l.categoria)}` : ''}</div>
        </div>
        ${statusBadgeHtml(l.status, l.statusDetail)}
      </label>`
    })
    .join('')

  ui.leadList.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', (ev) => {
      const i = Number((ev.target as HTMLInputElement).dataset.idx)
      if (!Number.isNaN(i) && leads[i]) {
        leads[i].selected = (ev.target as HTMLInputElement).checked
      }
    })
  })
}

async function processBatch(batchPhones: string[], sendNow: boolean) {
  if (!currentAuth || batchPhones.length === 0) return
  const batchLeads = batchPhones
    .map((p) => leads.find((l) => l.telefone === p))
    .filter((l): l is ProspectLead => Boolean(l))
  if (batchLeads.length === 0) return

  for (const l of batchLeads) l.status = 'processando'
  paintLeads()

  try {
    // 1) Save prospects in Flowik CRM
    const imp = await callExtensionApi(currentAuth.apiBaseUrl, 'maps-import', {
      method: 'POST',
      token: currentAuth.deviceToken,
      body: { itens: batchLeads },
    })
    if (imp.status === 401) {
      await clearAuth(SLUG)
      currentAuth = null
      await boot()
      return
    }
    if (!imp.ok) {
      throw new Error(imp.data.error || 'Falha ao salvar leads no CRM.')
    }

    // 2) Verify WhatsApp availability on WAHA
    const chk = await callExtensionApi<{
      results?: Array<{ telefone: string; has_whatsapp: boolean }>
    }>(currentAuth.apiBaseUrl, 'maps-check-whatsapp', {
      method: 'POST',
      token: currentAuth.deviceToken,
      body: { telefones: batchLeads.map((l) => l.telefone) },
    })
    if (!chk.ok) {
      throw new Error(chk.data.error || 'Falha ao validar WhatsApp.')
    }

    const waMap = new Map((chk.data.results || []).map((r) => [r.telefone, r.has_whatsapp]))
    const validForSend: ProspectLead[] = []

    for (const l of batchLeads) {
      const hasWa = waMap.get(l.telefone) ?? false
      if (hasWa) {
        l.status = 'whatsapp_ok'
        validForSend.push(l)
      } else {
        l.status = 'sem_whatsapp'
        l.selected = false
      }
    }
    paintLeads()

    if (!sendNow || validForSend.length === 0) return

    // 3) Auto-send first message immediately via WAHA and hand off replies to Flowik AI
    const camp = await callExtensionApi<{
      enviados?: number
      falhas?: number
      ja_contatados?: string[]
      results?: Array<{ telefone: string; status: string; error?: string }>
    }>(currentAuth.apiBaseUrl, 'maps-campaign', {
      method: 'POST',
      token: currentAuth.deviceToken,
      body: {
        mensagem_template: prefs.template.trim() || DEFAULT_TEMPLATE,
        telefones: validForSend.map((l) => l.telefone),
        auto_send_now: true,
        leads_inline: validForSend.map((l) => ({
          telefone: l.telefone,
          nome: l.nome,
          categoria: l.categoria,
          endereco: l.endereco,
        })),
      },
    })
    if (!camp.ok) {
      throw new Error(camp.data.error || 'Erro ao iniciar contato automático.')
    }

    const resMap = new Map((camp.data.results || []).map((r) => [r.telefone, r]))
    for (const l of validForSend) {
      const r = resMap.get(l.telefone)
      if (!r) continue
      if (r.status === 'enviado') l.status = 'enviado'
      else if (r.status === 'ja_contatado') l.status = 'ja_contatado'
      else {
        l.status = 'erro'
        l.statusDetail = r.error || 'falha_envio'
      }
    }
    showError('')
    paintLeads()
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro no processamento automático.'
    showError(message)
    for (const l of batchLeads) {
      if (l.status === 'processando') {
        l.status = 'erro'
        l.statusDetail = message
      }
    }
    paintLeads()
  }
}

async function flushAutoQueue(force = false) {
  if (autoWorkerRunning || !prefs.autoContact || !currentAuth) return
  if (!force && pendingAutoPhones.length < 3) return

  autoWorkerRunning = true
  try {
    while (pendingAutoPhones.length > 0) {
      const slice = pendingAutoPhones.splice(0, 5)
      if (ui.statusLine) {
        ui.statusLine.textContent = extracting
          ? `Prospectando ${leads.length} leads (${totalSent} contatados)...`
          : `Finalizando contatos (${pendingAutoPhones.length} restantes)...`
      }
      await processBatch(slice, true)
    }
    if (!extracting && ui.statusLine) {
      ui.statusLine.textContent = `Concluído! ${leads.length} extraídos · ${totalWhatsappOk} WhatsApp OK · ${totalSent} contatados.`
    }
  } finally {
    autoWorkerRunning = false
  }
}

// Register single global message listener to avoid duplicates
chrome.runtime.onMessage.addListener((msg) => {
  if (!currentAuth) return
  if (msg?.type === 'FLOWIK_MAPS_PROGRESS') {
    const e164 = normalizePhoneE164(msg.lead?.telefone || '')
    if (e164 && !leads.some((x) => x.telefone === e164)) {
      leads.push({
        telefone: e164,
        nome: msg.lead.nome || '',
        categoria: msg.lead.categoria || '',
        endereco: msg.lead.endereco || '',
        site: msg.lead.site || '',
        avaliacao: msg.lead.avaliacao || '',
        url: msg.lead.url || '',
        selected: true,
        status: 'extraido',
      })
      paintLeads()
      if (prefs.autoContact) {
        pendingAutoPhones.push(e164)
        void flushAutoQueue(false)
      }
    }
    if (ui.statusLine) {
      ui.statusLine.textContent = prefs.autoContact
        ? `Extraindo e prospectando... ${leads.length} únicos (${totalSent} contatados)`
        : `Extraindo: ${leads.length} leads únicos...`
    }
  } else if (msg?.type === 'FLOWIK_MAPS_DONE') {
    extracting = false
    if (ui.btnStart) ui.btnStart.disabled = false
    if (ui.btnStop) ui.btnStop.disabled = true
    if (prefs.autoContact && pendingAutoPhones.length > 0) {
      void flushAutoQueue(true)
    } else if (ui.statusLine) {
      ui.statusLine.textContent = msg.stopped
        ? `Extração parada (${leads.length} leads únicos).`
        : `Concluído! ${leads.length} extraídos · ${totalWhatsappOk} WhatsApp OK · ${totalSent} contatados.`
    }
  }
})

function renderMain() {
  if (!currentAuth) return
  app.innerHTML = `
    <div class="panel">
      <div class="row-between">
        <div>
          <p class="title">Flowik Prospecção</p>
          <p class="subtitle">${escapeHtml(currentAuth.tenantName)}</p>
        </div>
        <span class="badge badge-ok">Online</span>
      </div>

      <div class="metrics-grid">
        <div class="metric-box">
          <span class="metric-val" id="m-extracted">0</span>
          <span class="metric-lbl">Extraídos</span>
        </div>
        <div class="metric-box">
          <span class="metric-val metric-ok" id="m-wa">0</span>
          <span class="metric-lbl">WhatsApp OK</span>
        </div>
        <div class="metric-box">
          <span class="metric-val metric-accent" id="m-sent">0</span>
          <span class="metric-lbl">Contatados</span>
        </div>
      </div>

      <div class="card">
        <div class="row-between">
          <label class="label" for="msg-tpl">Mensagem inicial ({nome}, {cidade}, {categoria})</label>
          <select id="max-sel" class="select" style="width:auto;padding:4px 8px;font-size:11px;">
            <option value="1000" ${prefs.maxItems === 1000 ? 'selected' : ''}>Máximo (1000)</option>
            <option value="500" ${prefs.maxItems === 500 ? 'selected' : ''}>500 leads</option>
            <option value="250" ${prefs.maxItems === 250 ? 'selected' : ''}>250 leads</option>
            <option value="100" ${prefs.maxItems === 100 ? 'selected' : ''}>100 leads</option>
          </select>
        </div>
        <textarea id="msg-tpl" class="textarea" rows="3">${escapeHtml(prefs.template)}</textarea>
        <p id="msg-preview" class="subtitle"></p>

        <label class="checkbox-row">
          <input id="auto-contact" type="checkbox" ${prefs.autoContact ? 'checked' : ''} />
          <span><strong>Modo automático:</strong> extrair, validar WhatsApp e já iniciar contato com IA.</span>
        </label>

        <div class="row">
          <button id="btn-start" class="btn btn-accent" style="flex:1" ${extracting ? 'disabled' : ''}>
            Iniciar Prospecção
          </button>
          <button id="btn-stop" class="btn btn-danger" ${extracting ? '' : 'disabled'}>Parar</button>
        </div>
        <p id="status-line" class="subtitle">Abra uma pesquisa no Google Maps e clique em Iniciar Prospecção.</p>
      </div>

      <div id="feedback" class="error-msg" style="display:none"></div>

      <div id="review-card" class="card" style="display:none">
        <div class="row-between">
          <span class="label">Leads encontrados (<span id="lead-count">0</span>)</span>
          <button id="btn-send-selected" class="btn btn-primary" style="padding:5px 10px;font-size:11px;">
            Enviar selecionados
          </button>
        </div>
        <div id="lead-list" class="lead-list"></div>
      </div>

      <button id="btn-disconnect" class="btn btn-secondary">Desconectar dispositivo</button>
    </div>
  `

  ui = {
    statusLine: app.querySelector('#status-line') as HTMLParagraphElement,
    feedback: app.querySelector('#feedback') as HTMLDivElement,
    btnStart: app.querySelector('#btn-start') as HTMLButtonElement,
    btnStop: app.querySelector('#btn-stop') as HTMLButtonElement,
    btnSendSelected: app.querySelector('#btn-send-selected') as HTMLButtonElement,
    metricExtracted: app.querySelector('#m-extracted') as HTMLSpanElement,
    metricWa: app.querySelector('#m-wa') as HTMLSpanElement,
    metricSent: app.querySelector('#m-sent') as HTMLSpanElement,
    leadList: app.querySelector('#lead-list') as HTMLDivElement,
    leadCount: app.querySelector('#lead-count') as HTMLSpanElement,
    msgTpl: app.querySelector('#msg-tpl') as HTMLTextAreaElement,
    msgPreview: app.querySelector('#msg-preview') as HTMLParagraphElement,
    autoToggle: app.querySelector('#auto-contact') as HTMLInputElement,
    maxSelect: app.querySelector('#max-sel') as HTMLSelectElement,
    reviewCard: app.querySelector('#review-card') as HTMLDivElement,
  }

  if (liveError) showError(liveError)
  paintLeads()

  ui.msgTpl!.addEventListener('input', () => {
    prefs.template = ui.msgTpl!.value
    void savePrefs()
    if (ui.msgPreview) {
      ui.msgPreview.textContent = `Prévia: ${renderPreviewText(prefs.template, leads[0])}`
    }
  })

  ui.autoToggle!.addEventListener('change', () => {
    prefs.autoContact = ui.autoToggle!.checked
    void savePrefs()
  })

  ui.maxSelect!.addEventListener('change', () => {
    prefs.maxItems = Number(ui.maxSelect!.value || 1000)
    void savePrefs()
  })

  ui.btnStart!.addEventListener('click', async () => {
    showError('')
    leads = []
    pendingAutoPhones = []
    totalSent = 0
    totalWhatsappOk = 0
    paintLeads()

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !tab.url?.includes('/maps')) {
      showError('Abra uma pesquisa no Google Maps antes de iniciar a prospecção.')
      return
    }

    extracting = true
    ui.btnStart!.disabled = true
    ui.btnStop!.disabled = false
    ui.statusLine!.textContent = 'Buscando empresas no Google Maps...'

    chrome.tabs
      .sendMessage(tab.id, { type: 'FLOWIK_MAPS_START', maxItems: prefs.maxItems })
      .catch(() => {
        extracting = false
        ui.btnStart!.disabled = false
        ui.btnStop!.disabled = true
        showError('Recarregue a aba do Google Maps (F5) e clique novamente.')
      })
  })

  ui.btnStop!.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'FLOWIK_MAPS_STOP' }).catch(() => undefined)
    extracting = false
    ui.btnStop!.disabled = true
    ui.btnStart!.disabled = false
  })

  ui.btnSendSelected!.addEventListener('click', async () => {
    const targets = leads
      .filter((l) => l.selected && l.status !== 'enviado' && l.status !== 'ja_contatado')
      .map((l) => l.telefone)
    if (targets.length === 0) {
      showError('Selecione pelo menos 1 lead ainda não contatado.')
      return
    }
    ui.btnSendSelected!.disabled = true
    try {
      for (let i = 0; i < targets.length; i += 5) {
        await processBatch(targets.slice(i, i + 5), true)
      }
    } finally {
      ui.btnSendSelected!.disabled = false
    }
  })

  app.querySelector('#btn-disconnect')?.addEventListener('click', async () => {
    await clearAuth(SLUG)
    currentAuth = null
    await boot()
  })
}

async function boot() {
  await loadPrefs()
  currentAuth = await loadAuth(SLUG)
  if (!currentAuth) {
    renderPairingScreen(app, {
      extensionSlug: SLUG,
      title: 'Flowik Prospecção (Google Maps)',
      onPaired: (auth) => {
        currentAuth = auth
        renderMain()
      },
    })
    return
  }
  renderMain()
}

void boot()
