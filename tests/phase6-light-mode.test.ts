import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CRM_SRC = path.join(ROOT, 'CRM - FLOWIK Automation', 'frontend', 'src')

describe('Phase 6 — CRM Light Mode', () => {
  it('defines light-mode and isolated dark-sidebar CSS tokens in both Vite and Next.js stylesheets', () => {
    const viteCss = fs.readFileSync(path.join(CRM_SRC, 'index.css'), 'utf8')
    const nextCss = fs.readFileSync(path.join(ROOT, 'src', 'app', 'globals.css'), 'utf8')

    for (const css of [viteCss, nextCss]) {
      expect(css).toContain('data-crm-theme="light"')
      expect(css).toContain('--crm-sidebar-text:')
      expect(css).toContain('--crm-sidebar-hover:')
      expect(css).toContain('--crm-sidebar-border:')
      expect(css).toContain('--crm-success-text:')
      expect(css).toContain('--crm-warning-text:')
      expect(css).toContain('--crm-sky-text:')
      expect(css).toContain('--crm-chart-primary:')
      expect(css).toContain('.crm-logo-mark-canvas')
    }

    // Ensure Next.js light tokens stay strictly scoped to .crm-theme
    expect(nextCss).toContain('.crm-theme[data-crm-theme="light"]')
  })

  it('persists theme choice in localStorage with no-flash bootstrap script', () => {
    const ctx = fs.readFileSync(path.join(CRM_SRC, 'contexts', 'ThemeContext.tsx'), 'utf8')
    const html = fs.readFileSync(
      path.join(ROOT, 'CRM - FLOWIK Automation', 'frontend', 'index.html'),
      'utf8'
    )
    expect(ctx).toContain("'flowik:crm-theme'")
    expect(ctx).toContain('dataset.crmTheme')
    expect(html).toContain("localStorage.getItem('flowik:crm-theme')")
    expect(html).not.toMatch(/<html[^>]*class="dark"/)
  })

  it('keeps dark sidebar colors isolated via --crm-sidebar-* tokens in both shells', () => {
    const appLayout = fs.readFileSync(path.join(CRM_SRC, 'components', 'layout', 'AppLayout.tsx'), 'utf8')
    const appShell = fs.readFileSync(path.join(ROOT, 'src', 'components', 'crm', 'AppShell.tsx'), 'utf8')
    expect(appLayout).toContain('--crm-sidebar-text')
    expect(appLayout).toContain('--crm-sidebar-hover')
    expect(appLayout).toContain('Tema claro')
    expect(appShell).toContain('--crm-sidebar-text')
    expect(appShell).toContain('--crm-sidebar-hover')
    expect(appShell).toContain('data-crm-theme={theme}')
  })

  it('replaces hardcoded dark chart colors in Dashboard and Relatorios with CSS variables', () => {
    const dashboard = fs.readFileSync(path.join(CRM_SRC, 'pages', 'DashboardPage.tsx'), 'utf8')
    const relatorios = fs.readFileSync(path.join(CRM_SRC, 'pages', 'RelatoriosPage.tsx'), 'utf8')

    expect(dashboard).toContain("fill=\"var(--crm-accent)\"")
    expect(dashboard).toContain("fill=\"var(--crm-success)\"")
    expect(dashboard).not.toContain("backgroundColor: '#1A1B25'")
    expect(relatorios).toContain('var(--crm-chart-primary)')
    expect(relatorios).toContain('var(--crm-chart-muted)')
    expect(relatorios).not.toContain("fill=\"#F8F9FB\"")
  })
})
