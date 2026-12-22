// REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO
import '../../shared/styles.css'
import {
  callExtensionApi,
  clearAuth,
  extractCityFromAddress,
  loadAuth,
  normalizePhoneE164,
  type StoredDeviceAuth,
  type TermDocument,
} from '../../shared/api'
import { renderPairingScreen, renderTermsScreen } from '../../shared/ui'

interface ReviewLead {
  telefone: string
  nome: string
  categoria: string
  endereco: string
  site: string
  avaliacao: string
  url: string
  selected: boolean
  hasWhatsapp?: boolean
}

const SLUG = 'maps_leads' as const
const app = document.getElementById('app')!
let leads: ReviewLead[] = []
let currentAuth: StoredDeviceAuth | null = null

const WARNING_HTML = `
  <div class="warning-box">
    ⚠️ <strong>Atenção:</strong> enviar muitas mensagens ou contatar quem não pediu pode fazer seu número ser bloqueado ou banido do WhatsApp. Comece devagar, personalize a mensagem e respeite quem pedir para não receber.
  </div>
`

async function boot() {
  currentAuth = await loadAuth(SLUG)
  if (!currentAuth) {
    renderPairingScreen(app, {
      extensionSlug: SLUG,
      title: 'Captação de Leads (Google Maps)',
      onPaired: (auth) => {
        currentAuth = auth
        void verifyTermsAndRender()
      },
    })
    return
  }
  await verifyTermsAndRender()
}

async function verifyTermsAndRender() {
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
        renderMain()
      },
    })
    return
  }
  renderMain()
}

function renderPreview(template: string, lead?: ReviewLead): string {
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

function renderMain() {
  if (!currentAuth) return
  app.innerHTML = `
    <div class="panel">
      <div class="row-between">
        <div>
          <p class="title">Captação de Leads</p>
          <p class="subtitle">${currentAuth.tenantName}</p>
        </div>
        <span class="badge badge-ok">Conectada</span>
      </div>

      ${WARNING_HTML}

      <div class="card">
        <p class="subtitle">Pesquise no Google Maps (ex.: “dentistas em Curitiba”) e clique em <strong>Extrair</strong>.</p>
        <div class="row">
          <button id="btn-extract" class="btn btn-primary" style="flex:1">Extrair</button>
          <button id="btn-stop" class="btn btn-danger" disabled>Parar</button>
        </div>
        <p id="status-line" class="subtitle">Pronto para extrair.</p>
      </div>

      <div id="review-card" class="card" style="display:none">
        <div class="row-between">
          <span class="label">Leads revisáveis (<span id="lead-count">0</span>)</span>
          <button id="btn-check-wa" class="btn btn-secondary">Validar WhatsApp</button>
        </div>
        <div id="lead-list" style="max-height:180px;overflow:auto;display:flex;flex-direction:column;gap:6px;"></div>
        <label class="label" for="msg-tpl">Mensagem ({nome}, {cidade}, {categoria})</label>
        <textarea id="msg-tpl" class="textarea" rows="3">Olá {nome}! Vi que vocês atuam com {categoria} em {cidade}. Podemos conversar rapidamente?</textarea>
        <p id="msg-preview" class="subtitle"></p>
        <button id="btn-import-send" class="btn btn-accent">Iniciar campanha segura</button>
      </div>

      <div id="feedback" class="error-msg" style="display:none"></div>
      <button id="btn-disconnect" class="btn btn-secondary">Desconectar dispositivo</button>
    </div>
  `

  const btnExtract = app.querySelector('#btn-extract') as HTMLButtonElement
  const btnStop = app.querySelector('#btn-stop') as HTMLButtonElement
  const statusLine = app.querySelector('#status-line') as HTMLParagraphElement
  const reviewCard = app.querySelector('#review-card') as HTMLDivElement
  const leadList = app.querySelector('#lead-list') as HTMLDivElement
  const leadCount = app.querySelector('#lead-count') as HTMLSpanElement
  const msgTpl = app.querySelector('#msg-tpl') as HTMLTextAreaElement
  const msgPreview = app.querySelector('#msg-preview') as HTMLParagraphElement
  const btnCheckWa = app.querySelector('#btn-check-wa') as HTMLButtonElement
  const btnCampaign = app.querySelector('#btn-import-send') as HTMLButtonElement
  const feedback = app.querySelector('#feedback') as HTMLDivElement
  const btnDisconnect = app.querySelector('#btn-disconnect') as HTMLButtonElement

  const updatePreview = () => {
    msgPreview.textContent = `Prévia: ${renderPreview(msgTpl.value, leads[0])}\nResponda SAIR para não receber mais.`
  }
  msgTpl.addEventListener('input', updatePreview)
  updatePreview()

  const paintLeads = () => {
    leadCount.textContent = String(leads.length)
    reviewCard.style.display = leads.length > 0 ? 'flex' : 'none'
    leadList.innerHTML = leads
      .map(
        (l, idx) => `
      <label class="checkbox-row" style="padding:6px;border:1px solid #272835;border-radius:8px;background:#1a1b25;">
        <input type="checkbox" data-idx="${idx}" ${l.selected ? 'checked' : ''} />
        <div style="min-width:0;flex:1;">
          <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${l.nome || l.telefone}</div>
          <div class="subtitle">${l.telefone} ${l.hasWhatsapp === true ? '· WhatsApp OK' : l.hasWhatsapp === false ? '· Sem WhatsApp' : ''}</div>
        </div>
      </label>`
      )
      .join('')
    leadList.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', (ev) => {
        const i = Number((ev.target as HTMLInputElement).dataset.idx)
        if (!Number.isNaN(i) && leads[i]) {
          leads[i].selected = (ev.target as HTMLInputElement).checked
        }
      })
    })
    updatePreview()
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'FLOWIK_MAPS_PROGRESS') {
      statusLine.textContent = `Extraindo: ${msg.count}/${msg.max} leads...`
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
        })
        paintLeads()
      }
    } else if (msg?.type === 'FLOWIK_MAPS_DONE') {
      btnExtract.disabled = false
      btnStop.disabled = true
      statusLine.textContent = msg.stopped
        ? `Extração parada (${leads.length} números únicos E.164).`
        : `Extração concluída (${leads.length} números únicos E.164).`
    }
  })

  btnExtract.addEventListener('click', async () => {
    feedback.style.display = 'none'
    leads = []
    paintLeads()
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !tab.url?.includes('/maps')) {
      feedback.textContent = 'Abra uma pesquisa no Google Maps antes de extrair.'
      feedback.style.display = 'block'
      return
    }
    btnExtract.disabled = true
    btnStop.disabled = false
    statusLine.textContent = 'Iniciando extração...'
    chrome.tabs.sendMessage(tab.id, { type: 'FLOWIK_MAPS_START', maxItems: 50 }).catch(() => {
      feedback.textContent = 'Recarregue a aba do Google Maps e tente novamente.'
      feedback.style.display = 'block'
      btnExtract.disabled = false
      btnStop.disabled = true
    })
  })

  btnStop.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'FLOWIK_MAPS_STOP' }).catch(() => undefined)
    btnStop.disabled = true
  })

  btnCheckWa.addEventListener('click', async () => {
    if (!currentAuth || leads.length === 0) return
    btnCheckWa.disabled = true
    feedback.style.display = 'none'
    try {
      const imp = await callExtensionApi<{ novos?: number; usado?: number; limite?: number }>(
        currentAuth.apiBaseUrl,
        'maps-import',
        { method: 'POST', token: currentAuth.deviceToken, body: { itens: leads } }
      )
      if (!imp.ok) throw new Error(imp.data.error || 'Erro ao reservar créditos.')

      const chk = await callExtensionApi<{
        results?: Array<{ telefone: string; has_whatsapp: boolean }>
      }>(currentAuth.apiBaseUrl, 'maps-check-whatsapp', {
        method: 'POST',
        token: currentAuth.deviceToken,
        body: { telefones: leads.map((l) => l.telefone) },
      })
      if (!chk.ok) throw new Error(chk.data.error || 'Erro ao verificar WhatsApp.')
      const map = new Map((chk.data.results || []).map((r) => [r.telefone, r.has_whatsapp]))
      leads = leads.map((l) => ({
        ...l,
        hasWhatsapp: map.get(l.telefone) ?? l.hasWhatsapp,
        selected: map.get(l.telefone) === false ? false : l.selected,
      }))
      statusLine.textContent = `Uso: ${imp.data.usado}/${imp.data.limite} números. Verificação concluída.`
      paintLeads()
    } catch (err) {
      feedback.textContent = err instanceof Error ? err.message : 'Erro na validação.'
      feedback.style.display = 'block'
    } finally {
      btnCheckWa.disabled = false
    }
  })

  btnCampaign.addEventListener('click', async () => {
    if (!currentAuth) return
    const selected = leads.filter((l) => l.selected)
    if (selected.length === 0) {
      feedback.textContent = 'Selecione pelo menos 1 lead.'
      feedback.style.display = 'block'
      return
    }
    btnCampaign.disabled = true
    feedback.style.display = 'none'
    try {
      const imp = await callExtensionApi<{ usado?: number; limite?: number }>(
        currentAuth.apiBaseUrl,
        'maps-import',
        { method: 'POST', token: currentAuth.deviceToken, body: { itens: selected } }
      )
      if (!imp.ok) throw new Error(imp.data.error || 'Erro ao salvar leads.')

      const camp = await callExtensionApi<{ enfileirados?: number }>(
        currentAuth.apiBaseUrl,
        'maps-campaign',
        {
          method: 'POST',
          token: currentAuth.deviceToken,
          body: {
            mensagem_template: msgTpl.value.trim(),
            telefones: selected.map((l) => l.telefone),
          },
        }
      )
      if (!camp.ok) throw new Error(camp.data.error || 'Erro ao iniciar campanha.')
      statusLine.textContent = `Campanha criada! ${camp.data.enfileirados} leads na fila segura (máx. 25/dia, Seg–Sex 9h–18h).`
    } catch (err) {
      feedback.textContent = err instanceof Error ? err.message : 'Erro ao criar campanha.'
      feedback.style.display = 'block'
    } finally {
      btnCampaign.disabled = false
    }
  })

  btnDisconnect.addEventListener('click', async () => {
    await clearAuth(SLUG)
    currentAuth = null
    await boot()
  })
}

void boot()
