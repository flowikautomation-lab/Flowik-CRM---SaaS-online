// Flowik Prospecção — Google Maps high-yield business extractor
// Skips sponsored ads, strips Material icon glyphs, polls real DOM updates (fast & accurate).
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

function cleanText(raw: string | null | undefined): string {
  return (raw || '')
    .replace(/[\uE000-\uF8FF]/g, '') // Strip Material Symbols private-use glyphs (e.g. \ue5d4)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractText(el: Element | null): string {
  return cleanText(el?.textContent)
}

function isInvalidTitle(name: string): boolean {
  const n = cleanText(name).toLowerCase()
  if (!n || n.length < 2) return true
  if (
    n === 'patrocinado' ||
    n === 'sponsored' ||
    n === 'resultados' ||
    n === 'results' ||
    n === 'google maps' ||
    n.startsWith('patrocinado ') ||
    n.startsWith('sponsored ')
  ) {
    return true
  }
  return false
}

function isSponsoredCard(link: HTMLAnchorElement): boolean {
  const card = link.closest('div.Nv2PK') || link.parentElement?.parentElement
  if (!card) return false
  const labels = card.querySelectorAll('span, div, h1, h2')
  for (const el of Array.from(labels)) {
    if (el.children.length > 0) continue
    const txt = cleanText(el.textContent).toLowerCase()
    if (txt === 'patrocinado' || txt === 'sponsored' || txt === 'anúncio' || txt === 'ad') {
      return true
    }
  }
  return false
}

function getCardFallbackInfo(link: HTMLAnchorElement): { name: string; phone: string } {
  const card = link.closest('div.Nv2PK')
  const titleEl = card?.querySelector('div.qBF1Pd, .fontHeadlineSmall') || null
  const ariaName = cleanText(link.getAttribute('aria-label'))
  const domName = extractText(titleEl)
  const name = !isInvalidTitle(domName) ? domName : !isInvalidTitle(ariaName) ? ariaName : ''

  let phone = ''
  const phoneEl = card?.querySelector('span.UsdlK')
  if (phoneEl) {
    phone = extractText(phoneEl)
  } else if (card) {
    const rawCardText = cleanText(card.textContent)
    const match = rawCardText.match(/(?:\+55\s*)?(?:\(\d{2}\)|\d{2})\s*9?\d{4}[-\s]?\d{4}/)
    if (match) phone = match[0]
  }
  return { name, phone }
}

function getCurrentHeadingTitle(): string {
  const candidates = Array.from(document.querySelectorAll('h1.DUwDvf, div[role="main"] h1'))
  for (const el of candidates) {
    const txt = extractText(el)
    if (!isInvalidTitle(txt)) return txt
  }
  return ''
}

function parseDetailsPane(cardFallback: { name: string; phone: string }): Partial<RawMapLead> {
  const h1Title = getCurrentHeadingTitle()
  const nome = !isInvalidTitle(h1Title) ? h1Title : cardFallback.name

  const phoneBtn = document.querySelector('button[data-item-id^="phone:"]')
  const telAttr = (phoneBtn?.getAttribute('data-item-id') || '').replace(/^phone:tel:/i, '').trim()
  const telLink = (document.querySelector('a[href^="tel:"]') as HTMLAnchorElement | null)
    ?.getAttribute('href')
    ?.replace(/^tel:/i, '')
    .trim()
  const telefone = cleanText(telAttr || extractText(phoneBtn) || telLink || cardFallback.phone)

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

async function waitForDetailsPane(prevTitle: string, expectedName: string) {
  const maxWaitMs = 2200
  const stepMs = 80
  const start = Date.now()
  const targetLower = cleanText(expectedName).toLowerCase()
  const prevLower = cleanText(prevTitle).toLowerCase()

  while (Date.now() - start < maxWaitMs) {
    if (stopRequested) return
    const curTitle = getCurrentHeadingTitle()
    const curLower = curTitle.toLowerCase()
    const changed = Boolean(curLower) && curLower !== prevLower
    const matchesTarget =
      Boolean(targetLower) &&
      Boolean(curLower) &&
      (curLower.includes(targetLower) || targetLower.includes(curLower))

    if (changed || matchesTarget) {
      // Short settle so phone & address buttons finish rendering inside the detail pane
      await sleep(140)
      return
    }
    await sleep(stepMs)
  }
}

function isEndOfFeedReached(feed: Element | null): boolean {
  if (!feed) return false
  if (feed.querySelector('.HlvSq')) return true
  const txt = (feed.textContent || '').toLowerCase()
  return (
    txt.includes('você chegou ao final da lista') ||
    txt.includes('final da lista') ||
    txt.includes("you've reached the end of the list")
  )
}

async function runExtraction(maxItems: number) {
  stopRequested = false
  const seenUrls = new Set<string>()
  const collected: RawMapLead[] = []

  const feed = document.querySelector('div[role="feed"]')
  const getCards = () =>
    Array.from(document.querySelectorAll('a.hfpxzc')) as HTMLAnchorElement[]

  let stallRounds = 0
  let lastHeading = getCurrentHeadingTitle()

  while (!stopRequested && collected.length < maxItems && stallRounds < 10) {
    const list = getCards()
    let foundNew = false

    for (const link of list) {
      if (stopRequested || collected.length >= maxItems) break
      const href = link.href || ''
      if (!href || seenUrls.has(href)) continue
      seenUrls.add(href)

      // Skip Google Ads / Sponsored cards cleanly
      if (isSponsoredCard(link)) continue

      const fallback = getCardFallbackInfo(link)
      if (isInvalidTitle(fallback.name) && !fallback.phone) continue

      foundNew = true
      link.scrollIntoView({ block: 'nearest' })
      link.click()
      await waitForDetailsPane(lastHeading, fallback.name)

      const details = parseDetailsPane(fallback)
      const finalName = cleanText(details.nome || fallback.name)
      const finalPhone = cleanText(details.telefone || fallback.phone)

      if (details.nome && !isInvalidTitle(details.nome)) {
        lastHeading = details.nome
      }

      if (!isInvalidTitle(finalName) || finalPhone) {
        const lead: RawMapLead = {
          nome: isInvalidTitle(finalName) ? '' : finalName,
          telefone: finalPhone,
          categoria: details.categoria || '',
          endereco: details.endereco || '',
          site: details.site || '',
          avaliacao: details.avaliacao || '',
          url: href,
        }
        collected.push(lead)
        chrome.runtime
          .sendMessage({
            type: 'FLOWIK_MAPS_PROGRESS',
            count: collected.length,
            max: maxItems,
            lead,
          })
          .catch(() => undefined)
      }
    }

    if (stopRequested || collected.length >= maxItems) break

    if (feed) {
      const prevHeight = feed.scrollHeight
      feed.scrollTop = feed.scrollHeight
      await sleep(850)
      const endReached = isEndOfFeedReached(feed)
      if (endReached && feed.scrollHeight === prevHeight && !foundNew) {
        break
      }
      if (!foundNew && feed.scrollHeight > prevHeight) {
        stallRounds = 0
        continue
      }
    } else if (!foundNew) {
      break
    }

    stallRounds = foundNew ? 0 : stallRounds + 1
  }

  chrome.runtime
    .sendMessage({
      type: 'FLOWIK_MAPS_DONE',
      stopped: stopRequested,
      leads: collected,
    })
    .catch(() => undefined)
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'FLOWIK_MAPS_START') {
    const maxItems = Math.max(1, Math.min(2000, Number(msg.maxItems || 1000)))
    void runExtraction(maxItems)
    sendResponse({ ok: true })
  } else if (msg?.type === 'FLOWIK_MAPS_STOP') {
    stopRequested = true
    sendResponse({ ok: true })
  }
  return true
})
