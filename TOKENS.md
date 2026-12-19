# FLOWIK CRM — Design Tokens (`Fintech Dashboard UI` → Dark Theme)

> **Source of Truth:** Figma Community file *Fintech Dashboard UI Kit* (exported screenshots in `Design CRM/*.jpg`).
> **Adaptation:** Inverted Greyscale dark theme anchored to `#0D0D12` (Figma `Greyscale 900`), strictly scoped to the authenticated CRM (`CRM - FLOWIK Automation/frontend` at `/crm` and Next.js CRM/Auth/Onboarding routes via `.crm-theme`). Public landing pages are **not** modified.

---

## 1. Typography (`Inter Tight`)

Font family: `Inter Tight` (loaded via `next/font/google` in Next.js as `--font-inter-tight` and Google Fonts `<link>` in Vite CRM). Monospace fallback for IDs/codes/tabular timestamps: `JetBrains Mono`. All numeric KPIs, currency values, and table quantities MUST use `font-variant-numeric: tabular-nums`.

| Figma Style | Size | Line Height | Weight | Letter Spacing | Code Token |
|---|---|---|---|---|---|
| Heading 1 | `48px` | `58px` | `600` (Semibold) | `-0.02em` | `.crm-h1` |
| Heading 2 | `40px` | `48px` | `600` (Semibold) | `-0.02em` | `.crm-h2` |
| Heading 3 | `32px` | `40px` | `600` (Semibold) | `-0.015em` | `.crm-h3` |
| Heading 4 | `24px` | `31px` | `600` (Semibold) | `-0.015em` | `.crm-h4` |
| Heading 5 | `20px` | `27px` | `600` (Semibold) | `-0.01em` | `.crm-h5` |
| Heading 6 | `18px` | `25px` | `600` (Semibold) | `-0.01em` | `.crm-h6` |
| Body Large (Semibold / Medium / Regular) | `18px` | `27px` | `600 / 500 / 400` | `0` | `.crm-body-lg` |
| Body Medium (Semibold / Medium / Regular) | `16px` | `24px` | `600 / 500 / 400` | `0` | `.crm-body-md` |
| Body Small (Semibold / Medium / Regular) | `14px` | `20px` | `600 / 500 / 400` | `0` | `.crm-body-sm` |
| Body XSmall (Semibold / Medium / Regular) | `12px` | `17px` | `600 / 500 / 400` | `0` | `.crm-body-xs` |

---

## 2. Original Figma Color Scales (Extracted from `colors.jpg`, `colors 2.jpg`, `colors secundari.jpg`)

### Greyscale (12 colors)
`0`: `#F8F9FB` · `25`: `#F6F8FA` · `50`: `#ECEFF3` · `100`: `#DFE1E6` · `200`: `#C1C7CF` · `300`: `#A4ABB8` · `400`: `#808897` · `500`: `#666D80` · `600`: `#353849` · `700`: `#272835` · `800`: `#1A1B25` · `900`: `#0D0D12`

### Additional / Sky (6 colors)
`0`: `#EFF8FF` · `25`: `#D1F0F9` · `50`: `#7EDCF1` · `100`: `#33CFFF` · `200`: `#106A97` · `300`: `#0C4D6E`

### Alert / Success (6 colors)
`0`: `#EFFEFA` · `25`: `#DDF2EE` · `50`: `#9DE0D3` · `100`: `#40C4AA` · `200`: `#287F6E` · `300`: `#174E43`

### Alert / Warning (6 colors)
`0`: `#FFF6E0` · `25`: `#F9ECCB` · `50`: `#FBD982` · `100`: `#FFBD4C` · `200`: `#956321` · `300`: `#5B3D1E`

### Alert / Error (6 colors)
`0`: `#FEEFF2` · `25`: `#FADAE1` · `50`: `#ED8296` · `100`: `#DF1C41` · `200`: `#95122B` · `300`: `#710E21`

> **Note on Primary/Secondary:** The purple `Primary` scale from the raw Figma Style Guide is intentionally **not** used in FLOWIK CRM per Section 4 ("Sem cara de IA" — zero purple/violet gradients, neon glows, or decorative sparkles). All interactive brand accents use the sober Fintech Blue (`#2563EB` / `#1D4ED8`) and crisp high-contrast neutral pill (`#F8F9FB` on `#0D0D12`).

---

## 3. Semantic Dark Theme Mapping (`--crm-*`)

| Semantic Token | Dark Value | Light Figma Equivalent | Usage | WCAG Contrast Verified |
|---|---|---|---|---|
| `--crm-bg` (`bg`) | `#0D0D12` | `#FFFFFF` / `Greyscale 0` | Main application canvas | Base |
| `--crm-sidebar` | `#090A0F` | `Greyscale 900` (`#0D0D12`) | Left navigation rail | Base |
| `--crm-surface` (`surface`) | `#14161F` | `#FFFFFF` card | Primary cards, modals, drawers | Elevated by surface + 1px border |
| `--crm-surface-2` (`surface-2`) | `#1A1B25` | `Greyscale 25` (`#F6F8FA`) | Inputs, table headers, hover rows, segmented track | Elevated |
| `--crm-surface-3` | `#272835` | `Greyscale 50` (`#ECEFF3`) | Active segmented pill, secondary button fill | Elevated |
| `--crm-border` (`border`) | `#272835` | `Greyscale 50/100` (`#ECEFF3`) | Hairline card/table borders (replaces light shadows) | Structural |
| `--crm-border-strong` (`border-strong`) | `#353849` | `Greyscale 200` (`#C1C7CF`) | Hover/active borders, dividers | UI ≥ 1.6× step over surface |
| `--crm-text` (`text`) | `#F8F9FB` | `Greyscale 900` (`#0D0D12`) | Primary headings, body, active values | `18.1:1` on `bg`, `15.8:1` on `surface` |
| `--crm-text-muted` (`text-muted`) | `#A4ABB8` | `Greyscale 500` (`#666D80`) | Descriptions, secondary labels, nav items | `8.5:1` on `bg`, `7.5:1` on `surface` |
| `--crm-text-subtle` (`text-subtle`) | `#808897` | `Greyscale 400` (`#808897`) | Table column labels, placeholders, metadata | `5.3:1` on `bg`, `4.8:1` on `surface` (AA ≥ 4.5:1) |
| `--crm-accent` (`accent`) | `#2563EB` | `Secondary 100` (Fintech Blue) | Primary CTA button, focus rings, chart series 1 | `5.17:1` with `#FFFFFF` text (AA) |
| `--crm-accent-hover` (`accent-hover`) | `#1D4ED8` | `Secondary 200` | Hover state for primary accent buttons | `6.70:1` with `#FFFFFF` text |
| `--crm-accent-soft` | `rgba(37, 99, 235, 0.14)` | `Secondary 0` | Subtle blue info pills / active highlights | — |
| `--crm-primary-pill` | `#F8F9FB` | Active sidebar item (`#FFFFFF`) | Active sidebar nav pill (text `#0D0D12`) | `18.1:1` |
| `--crm-success` (`success`) | `#40C4AA` | `Alert/Success 100` | Connected status, positive deltas, toggles | `9.2:1` on `surface` |
| `--crm-success-soft` | `rgba(64, 196, 170, 0.14)` | `Alert/Success 0` | Positive status pill background | — |
| `--crm-warning` (`warning`) | `#FFBD4C` | `Alert/Warning 100` | Pending / QR Code / warnings | `10.8:1` on `surface` |
| `--crm-warning-soft` | `rgba(255, 189, 76, 0.14)` | `Alert/Warning 0` | Warning status pill background | — |
| `--crm-danger` (`danger`) | `#DF1C41` | `Alert/Error 100` | Solid destructive buttons, error borders | `5.05:1` with `#FFFFFF` text |
| `--crm-danger-text` | `#ED8296` | `Alert/Error 50` | Error text & links on dark surfaces | `7.4:1` on `surface` |
| `--crm-danger-soft` | `rgba(223, 28, 65, 0.14)` | `Alert/Error 0` | Error status pill background | — |
| `--crm-sky` | `#33CFFF` | `Additional/Sky 100` | Info bars, gauge accent, chart series 3 | `10.1:1` on `surface` |
| `--crm-sky-soft` | `rgba(51, 207, 255, 0.12)` | `Additional/Sky 0` | Info banner background | — |

### Inverse Light Tokens (Dark Sidebar Active Pill, Support Card & Circular Controls)

> Per Section 0.3 of the Correction Round: the sidebar is already dark in the original Figma (`#0D0D12`). Its light elements (active item pill, "Need Support?" card, collapse button, and footer `>` button) stay **light** using `--crm-inverse-*` tokens to preserve identical figure-ground contrast.

| Semantic Token | Inverse Value | Original Figma Equivalent | Usage | WCAG Contrast Verified |
|---|---|---|---|---|
| `--crm-inverse-surface` | `#FFFFFF` | `#FFFFFF` pill / card / button | Active nav pill, "Precisa de ajuda?" card, circular collapse & user `>` buttons | Base |
| `--crm-inverse-surface-2` | `#F6F8FA` | `Greyscale 25` | Hover state for inverse controls and support CTA | Elevated |
| `--crm-inverse-border` | `#ECEFF3` | `Greyscale 50` | Hairline borders on inverse card and support button | Structural |
| `--crm-inverse-text` | `#0D0D12` | `Greyscale 900` | Active nav text, support card title, icon strokes | `19.4:1` on `#FFFFFF` |
| `--crm-inverse-text-muted` | `#666D80` | `Greyscale 500` | Support card body copy & dismiss icon | `5.1:1` on `#FFFFFF` (AA ≥ 4.5:1) |
| `--crm-inverse-text-subtle` | `#808897` | `Greyscale 400` | Secondary muted metadata on light inverse surfaces | Large/UI only |

---

## 4. Spacing, Radii, Elevation & Breakpoints

- **Spacing scale:** `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`
- **Border radii:**
  - Controls / Inputs / Buttons: `8px` (`rounded-lg`)
  - Sidebar nav items / inner pills: `10px` (`rounded-[10px]`)
  - Nested cards / modals / dropdowns: `12px` (`rounded-xl`)
  - Main dashboard & section cards: `16px` (`rounded-2xl`)
  - Badges / toggles / steppers / avatars: `9999px` (`rounded-full`)
- **Elevation (Dark Theme):** Light-mode drop shadows are replaced with `1px solid var(--crm-border)` + progressive surface stepping (`#090A0F` → `#0D0D12` → `#14161F` → `#1A1B25` → `#272835`). No neon glows or heavy blur filters.
- **Breakpoints:** `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, container max-width `1440px`.

---

## 5. Light Mode Tokens (`[data-crm-theme="light"]`) — Phase 6

> Mapped 1:1 from `Design CRM/*.jpg`. Persisted via `localStorage` key `flowik:crm-theme` (`dark` default) with inline no-flash bootstrap in `index.html`. Public landing pages remain completely isolated (`.crm-theme[data-crm-theme="light"]` in `src/app/globals.css`).

| Semantic Token | Dark Value | Light Value | Usage |
|---|---|---|---|
| `--crm-bg` | `#0D0D12` | `#F8F9FB` | Main application canvas |
| `--crm-surface` | `#14161F` | `#FFFFFF` | Cards, modals, drawers |
| `--crm-surface-2` | `#1A1B25` | `#F6F8FA` | Inputs, table headers, hover rows |
| `--crm-surface-3` | `#272835` | `#ECEFF3` | Subtle fills, chart tracks, inactive toggles |
| `--crm-border` | `#272835` | `#DFE1E6` | Hairline borders |
| `--crm-border-strong` | `#353849` | `#C1C7CF` | Hover borders, dividers |
| `--crm-text` | `#F8F9FB` | `#0D0D12` | Primary headings & body |
| `--crm-text-muted` | `#A4ABB8` | `#525866` | Secondary copy (`7.1:1` on `#FFFFFF`) |
| `--crm-text-subtle` | `#808897` | `#666D80` | Metadata & placeholders (`5.1:1` on `#FFFFFF`, `4.85:1` on `#F8F9FB`) |
| `--crm-primary-pill` | `#F8F9FB` | `#0D0D12` | Primary contrast CTAs & active tabs |
| `--crm-primary-pill-fg` | `#0D0D12` | `#FFFFFF` | Foreground on primary contrast CTAs |
| `--crm-success` / `-text` / `-soft` | `#40C4AA` / `#40C4AA` / `14%` | `#287F6E` / `#174E43` / `#EFFEFA` | Connected/hot status (`9.6:1`) |
| `--crm-warning` / `-text` / `-soft` | `#FFBD4C` / `#FFBD4C` / `14%` | `#D98218` / `#854D0E` / `#FFF6E0` | Pending/warm status (`7.1:1`) |
| `--crm-danger` / `-text` / `-soft` | `#DF1C41` / `#ED8296` / `14%` | `#DF1C41` / `#95122B` / `#FEEFF2` | Error/destructive (`8.2:1`) |
| `--crm-sky` / `-text` / `-soft` | `#33CFFF` / `#7EDCF1` / `12%` | `#106A97` / `#0C4D6E` / `#EFF8FF` | Info/scheduled (`8.9:1`) |
| `--crm-chart-muted` / `-primary` | `#353849` / `#F8F9FB` | `#DFE1E6` / `#0D0D12` | Recharts bar series |

### Isolated Dark-Sidebar Tokens (Constant Across Dark & Light Modes)

| Token | Value | Usage |
|---|---|---|
| `--crm-sidebar` | `#090A0F` | Left rail background |
| `--crm-sidebar-hover` | `#14161F` | Nav hover & avatar fallback |
| `--crm-sidebar-border` | `#1E202C` | Right hairline border & collapsed dividers |
| `--crm-sidebar-text` | `#F8F9FB` | Brand lockup & user name |
| `--crm-sidebar-text-muted` | `#A4ABB8` | Inactive nav links |
| `--crm-sidebar-text-subtle` | `#808897` | Section headers (`PRINCIPAL`, `OPERAÇÃO`, `OUTROS`) |
