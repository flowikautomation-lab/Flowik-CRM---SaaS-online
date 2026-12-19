import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const PAGES_DIR = path.join(ROOT, 'CRM - FLOWIK Automation', 'frontend', 'src', 'pages')

const PHASE4_PAGES = [
  'ContatosPage.tsx',
  'InboxPage.tsx',
  'AgendaPage.tsx',
  'RoteadoresPage.tsx',
  'OSIntelligencePage.tsx',
  'ConexoesPage.tsx',
  'ProdutosPage.tsx',
  'RelatoriosPage.tsx',
  'ConsumoPage.tsx',
]

function readPage(file: string): string {
  return fs.readFileSync(path.join(PAGES_DIR, file), 'utf8')
}

describe('Phase 4 pages visual fidelity & Section 1 cleanup', () => {
  it('removes AI clichés, legacy light-mode classes, and monospace labels across all 9 pages', () => {
    const forbiddenPatterns: Array<[string, RegExp]> = [
      ['font-mono', /\bfont-mono\b/],
      ['uppercase tracking-wider', /uppercase\s+tracking-wider/],
      ['border-dashed', /\bborder-dashed\b/],
      ['bg-gradient-to-', /\bbg-gradient-to-/],
      ['bg-white', /\bbg-white\b/],
      ['bg-[#EEF2F6]', /bg-\[#EEF2F6\]/i],
      ['text-[#1A1B25]', /text-\[#1A1B25\]/i],
      ['Bem-vindo de volta', /Bem-vindo de volta/i],
      ['Omnichannel', /Omnichannel/i],
      ['Voz IA', /Voz IA/i],
      ['Vapi', /\bVapi\b/i],
      ['Sparkles', /\bSparkles\b/],
      ['Tempo real', /Tempo real/i],
      ['backdrop-blur-', /\bbackdrop-blur-/],
    ]

    for (const file of PHASE4_PAGES) {
      const content = readPage(file)
      for (const [label, regex] of forbiddenPatterns) {
        expect(content, `${file} should not contain ${label}`).not.toMatch(regex)
      }
      expect(content, `${file} should include SkeletonBlock`).toMatch(/\bSkeletonBlock\b/)
    }
  })

  it('implements Contatos qualification tabs and PaginationBar', () => {
    const content = readPage('ContatosPage.tsx')
    expect(content).toContain("'Todos'")
    expect(content).toContain("'Quentes'")
    expect(content).toContain("'Mornos'")
    expect(content).toContain("'Frios'")
    expect(content).toContain('PaginationBar')
    expect(content).toContain('classifyLeadQualification')
  })

  it('implements Agentes (RoteadoresPage) faithful to Recipients with Ativo/Em pausa and actions', () => {
    const content = readPage('RoteadoresPage.tsx')
    expect(content).toContain("'Ativo'")
    expect(content).toContain("'Em pausa'")
    expect(content).toContain('Pencil')
    expect(content).toContain('Trash2')
    expect(content).toContain('ChevronRight')
    expect(content).not.toMatch(/<Info\b/)
  })

  it('fixes Relatorios appointments query column from data_hora to inicio', () => {
    const content = readPage('RelatoriosPage.tsx')
    expect(content).toContain(".gte('inicio', since)")
    expect(content).not.toContain('data_hora')
  })

  it('keeps public and CRM flowik-mark.svg byte-identical with the official swept mark', () => {
    const rootSvg = fs.readFileSync(path.join(ROOT, 'public', 'flowik-mark.svg'), 'utf8')
    const crmSvg = fs.readFileSync(
      path.join(ROOT, 'CRM - FLOWIK Automation', 'frontend', 'public', 'flowik-mark.svg'),
      'utf8'
    )
    expect(rootSvg).toBe(crmSvg)
    expect(rootSvg).toContain('viewBox="0 0 44 26"')
    expect((rootSvg.match(/<path\b/g) || []).length).toBe(2)
  })
})
