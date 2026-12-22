// Shared Pairing & Terms Acceptance DOM helpers for Flowik CRM Chrome Extensions
// REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO

import {
  DEFAULT_FUNCTIONS_BASE,
  callExtensionApi,
  saveAuth,
  type ExtensionSlug,
  type StoredDeviceAuth,
  type TermDocument,
} from './api'

export function renderPairingScreen(
  container: HTMLElement,
  opts: {
    extensionSlug: ExtensionSlug
    title: string
    onPaired: (auth: StoredDeviceAuth) => void
  }
) {
  container.innerHTML = `
    <div class="panel">
      <div class="card">
        <p class="title">${opts.title}</p>
        <p class="subtitle">Abra <strong>Integrações</strong> no Flowik CRM, clique em <strong>Conectar</strong> e cole o código de 8 caracteres gerado.</p>
        <label class="label" for="pair-code">Código de pareamento</label>
        <input id="pair-code" class="input" type="text" placeholder="ABCD-1234" maxlength="9" autocomplete="off" />
        <label class="label" for="device-name">Nome deste computador</label>
        <input id="device-name" class="input" type="text" value="Chrome — Meu computador" maxlength="60" />
        <div id="pair-error" class="error-msg" style="display:none"></div>
        <button id="pair-btn" class="btn btn-primary" type="button">Conectar dispositivo</button>
      </div>
    </div>
  `

  const codeInput = container.querySelector('#pair-code') as HTMLInputElement
  const nameInput = container.querySelector('#device-name') as HTMLInputElement
  const errEl = container.querySelector('#pair-error') as HTMLDivElement
  const btn = container.querySelector('#pair-btn') as HTMLButtonElement

  btn.addEventListener('click', async () => {
    const code = codeInput.value.trim().toUpperCase()
    if (!code) {
      errEl.textContent = 'Cole o código de pareamento.'
      errEl.style.display = 'block'
      return
    }
    errEl.style.display = 'none'
    btn.disabled = true
    btn.textContent = 'Conectando...'
    try {
      const res = await callExtensionApi<{
        device_token?: string
        device_id?: string
        tenant_name?: string
        term_accepted?: boolean
        latest_term?: TermDocument
      }>(DEFAULT_FUNCTIONS_BASE, 'extension-pair', {
        method: 'POST',
        body: {
          code,
          extension_slug: opts.extensionSlug,
          device_name: nameInput.value.trim() || 'Chrome',
        },
      })
      if (!res.ok || !res.data.device_token) {
        errEl.textContent = res.data.error || 'Código inválido ou expirado.'
        errEl.style.display = 'block'
        return
      }
      const auth: StoredDeviceAuth = {
        deviceToken: res.data.device_token,
        deviceId: res.data.device_id || '',
        tenantName: res.data.tenant_name || 'Flowik CRM',
        extensionSlug: opts.extensionSlug,
        termAccepted: Boolean(res.data.term_accepted),
        termVersion: res.data.latest_term?.versao,
        apiBaseUrl: DEFAULT_FUNCTIONS_BASE,
      }
      await saveAuth(auth)
      opts.onPaired(auth)
    } catch {
      errEl.textContent = 'Erro de rede ao conectar ao servidor.'
      errEl.style.display = 'block'
    } finally {
      btn.disabled = false
      btn.textContent = 'Conectar dispositivo'
    }
  })
}

export function renderTermsScreen(
  container: HTMLElement,
  opts: {
    auth: StoredDeviceAuth
    term: TermDocument
    onAccepted: (updated: StoredDeviceAuth) => void
  }
) {
  container.innerHTML = `
    <div class="panel">
      <div class="card">
        <p class="title">${opts.term.titulo} (v${opts.term.versao})</p>
        <p class="subtitle">Leia integralmente e marque a caixa abaixo para liberar o uso.</p>
        <div style="background:#0d0d12;border:1px solid #272835;border-radius:8px;padding:10px;font-size:12px;line-height:1.5;max-height:220px;overflow:auto;">
          ${opts.term.texto}
        </div>
        <label class="checkbox-row">
          <input id="term-check" type="checkbox" />
          <span>Li e aceito integralmente este termo de compromisso.</span>
        </label>
        <div id="term-error" class="error-msg" style="display:none"></div>
        <button id="term-btn" class="btn btn-primary" type="button" disabled>Aceitar e continuar</button>
      </div>
    </div>
  `
  const check = container.querySelector('#term-check') as HTMLInputElement
  const btn = container.querySelector('#term-btn') as HTMLButtonElement
  const errEl = container.querySelector('#term-error') as HTMLDivElement

  check.addEventListener('change', () => {
    btn.disabled = !check.checked
  })

  btn.addEventListener('click', async () => {
    if (!check.checked) return
    btn.disabled = true
    errEl.style.display = 'none'
    try {
      const res = await callExtensionApi<{ accepted?: boolean }>(
        opts.auth.apiBaseUrl,
        'extension-terms',
        {
          method: 'POST',
          token: opts.auth.deviceToken,
          body: {
            extension_slug: opts.auth.extensionSlug,
            versao: opts.term.versao,
            aceito: true,
          },
        }
      )
      if (!res.ok) {
        errEl.textContent = res.data.error || 'Não foi possível registrar seu aceite.'
        errEl.style.display = 'block'
        return
      }
      const updated: StoredDeviceAuth = {
        ...opts.auth,
        termAccepted: true,
        termVersion: opts.term.versao,
      }
      await saveAuth(updated)
      opts.onAccepted(updated)
    } catch {
      errEl.textContent = 'Erro de rede ao registrar aceite.'
      errEl.style.display = 'block'
    } finally {
      btn.disabled = !check.checked
    }
  })
}
