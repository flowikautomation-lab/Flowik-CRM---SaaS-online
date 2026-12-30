export interface FormattedEmailBlock {
  type: 'paragraph' | 'heading' | 'bullet' | 'divider' | 'meta'
  text: string
  links?: Array<{ label: string; url: string }>
}

const NAMED_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&ndash;': '-',
  '&mdash;': ', ',
  '&hellip;': '...',
}

export function decodeHtmlEntities(input: string | null | undefined): string {
  if (!input) return ''
  return String(input)
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp|ndash|mdash|hellip);/gi, (match) => {
      return NAMED_ENTITIES[match.toLowerCase()] ?? match
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec)
      return Number.isFinite(code) && code > 0 && code < 1114111
        ? String.fromCodePoint(code)
        : ''
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 && code < 1114111
        ? String.fromCodePoint(code)
        : ''
    })
}

export function friendlyLinkLabel(url: string): string {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./i, '')
    const path = u.pathname && u.pathname !== '/' ? u.pathname : ''
    const shortPath = path.length > 26 ? `${path.slice(0, 23)}...` : path
    return `${host}${shortPath}`
  } catch {
    return 'Abrir link'
  }
}

/**
 * Cleans plain-text emails that come with ASCII borders (**** / ====),
 * wrapped 72-column lines, and raw multi-line tracking URLs in parentheses.
 */
export function formatCleanEmailPlainText(raw: string | null | undefined): FormattedEmailBlock[] {
  const decoded = decodeHtmlEntities(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '')
    .trim()

  if (!decoded) return []

  // Join URLs wrapped across lines inside parentheses: ( https://...\n utm_... )
  const normalized = decoded
    .replace(/\(\s*(https?:\/\/[^\s)]+)\s*\n\s*([^\s)]+)\s*\)/gi, (_, a: string, b: string) => {
      return `(${a}${b})`
    })
    .replace(/\(\s*(https?:\/\/[^\s)]+)\s*\n\s*([^\s)]+)\s*\)/gi, (_, a: string, b: string) => {
      return `(${a}${b})`
    })
    .replace(/\(\s*(https?:\/\/[^\s)]+)\s*\)/gi, (_, url: string) => {
      return `[[LINK:${url.trim()}]]`
    })

  const rawLines = normalized.split('\n')
  const blocks: FormattedEmailBlock[] = []
  let buffer: string[] = []
  let lastWasDivider = false

  const extractLinksAndText = (line: string): { text: string; links: Array<{ label: string; url: string }> } => {
    const links: Array<{ label: string; url: string }> = []
    let text = line.replace(/\[\[LINK:(https?:\/\/[^\]]+)\]\]/gi, (_, url: string) => {
      const cleanUrl = url.trim().replace(/[),.;]+$/, '')
      links.push({ label: friendlyLinkLabel(cleanUrl), url: cleanUrl })
      return ''
    })
    // Also detect standalone long tracking URLs directly in the text
    text = text.replace(/(https?:\/\/[^\s<>()]+(?:\?[^\s<>()]+)?)/gi, (url) => {
      const cleanUrl = url.trim().replace(/[),.;]+$/, '')
      if (cleanUrl.length > 48 || cleanUrl.includes('utm_')) {
        links.push({ label: friendlyLinkLabel(cleanUrl), url: cleanUrl })
        return ''
      }
      return cleanUrl
    })
    text = text.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim()
    return { text, links }
  }

  const flushBuffer = () => {
    if (buffer.length === 0) return
    const merged = buffer.join(' ').replace(/\s{2,}/g, ' ').trim()
    buffer = []
    if (!merged) return
    const { text, links } = extractLinksAndText(merged)
    if (!text && links.length === 0) return
    blocks.push({
      type: 'paragraph',
      text,
      links: links.length > 0 ? links : undefined,
    })
    lastWasDivider = false
  }

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim()
    if (!line) {
      flushBuffer()
      continue
    }

    // Repeated ASCII separator lines (*****, =====, -----)
    if (/^[*=\-_~]{5,}$/.test(line)) {
      flushBuffer()
      if (!lastWasDivider && blocks.length > 0) {
        blocks.push({ type: 'divider', text: '' })
        lastWasDivider = true
      }
      continue
    }

    // Heading sandwiched between separators
    const prevSep = i > 0 && /^[*=\-_~]{5,}$/.test(rawLines[i - 1].trim())
    const nextSep = i + 1 < rawLines.length && /^[*=\-_~]{5,}$/.test(rawLines[i + 1].trim())
    if (prevSep && nextSep) {
      flushBuffer()
      const { text, links } = extractLinksAndText(line)
      if (text) blocks.push({ type: 'heading', text, links: links.length > 0 ? links : undefined })
      lastWasDivider = false
      continue
    }

    // Bullet item (*, •, -)
    if (/^[•*\-]\s+/.test(line)) {
      flushBuffer()
      let itemText = line.replace(/^[•*\-]\s+/, '').trim()
      // Swallow continuation lines that are not new bullets/separators/empty
      while (i + 1 < rawLines.length) {
        const peek = rawLines[i + 1].trim()
        if (!peek || /^[•*\-]\s+/.test(peek) || /^[*=\-_~]{5,}$/.test(peek)) break
        if (/^[A-Za-zÀ-ÿ ]{2,24}:\s+/.test(peek)) break
        itemText += ` ${peek}`
        i += 1
      }
      const { text, links } = extractLinksAndText(itemText)
      blocks.push({ type: 'bullet', text, links: links.length > 0 ? links : undefined })
      lastWasDivider = false
      continue
    }

    // Short key-value metadata lines like "Repository: ..." / "Workflow: ..."
    if (/^[A-Za-zÀ-ÿ0-9 ]{2,22}:\s+\S/.test(line) && line.length < 140) {
      flushBuffer()
      const { text, links } = extractLinksAndText(line)
      blocks.push({ type: 'meta', text, links: links.length > 0 ? links : undefined })
      lastWasDivider = false
      continue
    }

    // Standalone link line
    if (/^\[\[LINK:https?:\/\/[^\]]+\]\]$/i.test(line)) {
      const { links } = extractLinksAndText(line)
      if (buffer.length > 0) {
        const merged = buffer.join(' ').trim()
        buffer = []
        const res = extractLinksAndText(merged)
        blocks.push({
          type: 'paragraph',
          text: res.text,
          links: [...res.links, ...links],
        })
      } else if (blocks.length > 0 && blocks[blocks.length - 1].type !== 'divider') {
        const prev = blocks[blocks.length - 1]
        prev.links = [...(prev.links || []), ...links]
      } else {
        blocks.push({ type: 'paragraph', text: '', links })
      }
      lastWasDivider = false
      continue
    }

    buffer.push(line)
  }
  flushBuffer()

  // Remove trailing divider if any
  while (blocks.length > 0 && blocks[blocks.length - 1].type === 'divider') {
    blocks.pop()
  }

  return blocks
}

const ALLOWED_EMAIL_TAGS = new Set([
  'P', 'DIV', 'SPAN', 'BR', 'HR',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'UL', 'OL', 'LI',
  'A', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SMALL', 'SUP', 'SUB',
  'BLOCKQUOTE', 'PRE', 'CODE',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD',
  'IMG',
])

const DROP_EMAIL_SUBTREE_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT',
  'BUTTON', 'SELECT', 'TEXTAREA', 'META', 'LINK', 'BASE', 'SVG', 'MATH',
  'TEMPLATE', 'NOSCRIPT',
])

function isSafeEmailUrl(raw: string, allowDataImage = false): boolean {
  const cleaned = raw.replace(/[\u0000-\u0020\u007f]+/g, '').trim()
  if (!cleaned) return false
  if (/^https?:\/\//i.test(cleaned)) return true
  if (!allowDataImage && /^(mailto:|tel:)/i.test(cleaned)) return true
  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cleaned)) return true
  return false
}

/**
 * Sanitizes HTML email bodies using a strict DOMParser allowlist so untrusted
 * inbound email HTML cannot execute scripts or bypass regex filters.
 */
export function sanitizeEmailHtml(html: string | null | undefined): string {
  if (!html) return ''
  const raw = String(html)
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return raw.replace(/<[^>]+>/g, '').trim()
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html')

  const sanitizeNode = (node: Node): void => {
    const children = Array.from(node.childNodes)
    for (const child of children) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.parentNode?.removeChild(child)
        continue
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue

      const el = child as Element
      const tag = el.tagName.toUpperCase()

      if (DROP_EMAIL_SUBTREE_TAGS.has(tag)) {
        el.parentNode?.removeChild(el)
        continue
      }

      sanitizeNode(el)

      if (!ALLOWED_EMAIL_TAGS.has(tag)) {
        // Unwrap unknown containers while keeping sanitized children
        const parent = el.parentNode
        if (parent) {
          while (el.firstChild) parent.insertBefore(el.firstChild, el)
          parent.removeChild(el)
        }
        continue
      }

      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase()
        if (tag === 'A' && name === 'href') {
          if (!isSafeEmailUrl(attr.value, false)) {
            el.removeAttribute(attr.name)
          } else {
            el.setAttribute('href', attr.value.trim())
            el.setAttribute('target', '_blank')
            el.setAttribute('rel', 'noopener noreferrer')
          }
          continue
        }
        if (tag === 'IMG' && name === 'src') {
          if (!isSafeEmailUrl(attr.value, true)) {
            el.removeAttribute(attr.name)
          } else {
            el.setAttribute('src', attr.value.trim())
            el.setAttribute('loading', 'lazy')
            el.setAttribute('referrerpolicy', 'no-referrer')
          }
          continue
        }
        if (tag === 'IMG' && (name === 'alt' || name === 'width' || name === 'height')) {
          continue
        }
        if ((tag === 'TD' || tag === 'TH') && (name === 'colspan' || name === 'rowspan')) {
          continue
        }
        // Drop all other attributes (on*, style, id, class, srcdoc, xlink:*, etc.)
        el.removeAttribute(attr.name)
      }
    }
  }

  sanitizeNode(doc.body)
  return doc.body.innerHTML.trim()
}

/**
 * Converts stored HTML welcome/campaign bodies into readable plain text
 * without raw <p> tags or {{variables}} when editing in the CRM UI.
 */
export function htmlToEditablePlainText(raw: string | null | undefined): string {
  if (!raw) return ''
  return decodeHtmlEntities(raw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<\/div>\s*<div[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\s*,\s*\{\{\s*nome\s*\}\}/gi, '')
    .replace(/\{\{\s*nome\s*\}\}/gi, '')
    .replace(/\{\{\s*oferta\s*\}\}/gi, 'nossas soluções')
    .replace(/\{\{\s*empresa\s*\}\}/gi, 'nossa equipe')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Extracts a clean display name without ugly dashes or raw angle brackets.
 */
export function cleanSenderDisplay(name: string | null | undefined, email: string): {
  displayName: string
  displayEmail: string
} {
  const safeEmail = (email || '').trim().replace(/^<|>$/g, '')
  const rawName = decodeHtmlEntities(name || '').trim()
  const displayName = rawName && rawName.toLowerCase() !== safeEmail.toLowerCase()
    ? rawName
    : safeEmail.split('@')[0] || safeEmail
  return { displayName, displayEmail: safeEmail }
}
