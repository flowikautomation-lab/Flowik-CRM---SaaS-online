// Built from scratch for Flowik CRM — Google Maps visible result extractor
export interface RawMapLead {
  nome: string
  telefone: string
  categoria: string
  endereco: string
  site: string
  avaliacao: string
  url: string
}

let stopRequested = false

function extractText(el: Element | null): string {
  return (el?.textContent || '').replace(/\s+/g, ' ').trim()
}

function parseDetailsPane(): Partial<RawMapLead> {
  const nome = extractText(document.querySelector('h1.DUwDvf, h1'))
  const phoneBtn = document.querySelector('button[data-item-id^="phone:"]')
  const telefone = (phoneBtn?.getAttribute('data-item-id') || '').replace(/^phone:tel:/i, '').trim() ||
    extractText(phoneBtn)
  const addressBtn = document.querySelector('button[data-item-id="address"]')
  const endereco = extractText(addressBtn)
  const siteAnchor = document.querySelector('a[data-item-id="authority"]') as HTMLAnchorElement | null
  const site = siteAnchor?.href || ''
  const categoria = extractText(document.querySelector('button[jsaction*="category"]'))
  const avaliacao = extractText(document.querySelector('div.F7nice span[aria-hidden="true"]'))
  return { nome, telefone, categoria, endereco, site, avaliacao, url: location.href }
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

async function runExtraction(maxItems: number) {
  stopRequested = false
  const seen = new Set<string>()
  const collected: RawMapLead[] = []

  const feed = document.querySelector('div[role="feed"]')
  const cards = () =>
    Array.from(document.querySelectorAll('a.hfpxzc')) as HTMLAnchorElement[]

  let stallRounds = 0
  while (!stopRequested && collected.length < maxItems && stallRounds < 5) {
    const list = cards()
    let foundNew = false
    for (const link of list) {
      if (stopRequested || collected.length >= maxItems) break
      const href = link.href || ''
      if (!href || seen.has(href)) continue
      seen.add(href)
      foundNew = true

      link.click()
      await sleep(1100)
      const details = parseDetailsPane()
      if (details.nome || details.telefone) {
        collected.push({
          nome: details.nome || link.getAttribute('aria-label') || '',
          telefone: details.telefone || '',
          categoria: details.categoria || '',
          endereco: details.endereco || '',
          site: details.site || '',
          avaliacao: details.avaliacao || '',
          url: href,
        })
        chrome.runtime.sendMessage({
          type: 'FLOWIK_MAPS_PROGRESS',
          count: collected.length,
          max: maxItems,
          lead: collected[collected.length - 1],
        }).catch(() => undefined)
      }
    }

    if (feed) {
      feed.scrollTop = feed.scrollHeight
      await sleep(1200)
    }
    stallRounds = foundNew ? 0 : stallRounds + 1
  }

  chrome.runtime.sendMessage({
    type: 'FLOWIK_MAPS_DONE',
    stopped: stopRequested,
    leads: collected,
  }).catch(() => undefined)
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'FLOWIK_MAPS_START') {
    const maxItems = Math.max(1, Math.min(200, Number(msg.maxItems || 50)))
    void runExtraction(maxItems)
    sendResponse({ ok: true })
  } else if (msg?.type === 'FLOWIK_MAPS_STOP') {
    stopRequested = true
    sendResponse({ ok: true })
  }
  return true
})
