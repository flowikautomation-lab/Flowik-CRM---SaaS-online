import '../../shared/styles.css'

const statusEl = document.getElementById('perm-status') as HTMLParagraphElement
const btn = document.getElementById('perm-btn') as HTMLButtonElement

async function requestMic() {
  btn.disabled = true
  statusEl.textContent = 'Aguardando confirmação do navegador...'
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((t) => t.stop())
    statusEl.textContent = 'Microfone liberado! Você já pode voltar ao painel lateral.'
    chrome.runtime.sendMessage({ type: 'FLOWIK_MEET_MIC_GRANTED' }).catch(() => undefined)
    window.setTimeout(() => window.close(), 900)
  } catch (err) {
    btn.disabled = false
    statusEl.textContent =
      err instanceof Error
        ? `Permissão não concedida (${err.message}). Clique no ícone de cadeado da barra e permita o microfone.`
        : 'Permissão de microfone negada.'
  }
}

btn.addEventListener('click', () => void requestMic())
void requestMic()
