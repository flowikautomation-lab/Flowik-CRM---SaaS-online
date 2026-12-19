# FLOWIK CRM — Component Inventory (`COMPONENTS.md`)

> Mapped from *Fintech Dashboard UI Kit* (`Design CRM/*.jpg`) to reusable dark-theme React components (with inverse light sidebar primitives) in both the Vite CRM (`CRM - FLOWIK Automation/frontend/src/components/`) and Next.js authenticated CRM routes (`src/components/crm/`).

| Figma Component | Reference Image | Code Component | Key Props / Variants | States |
|---|---|---|---|---|
| **Logo Block** | `deashbord.jpg`, `acont.jpg` | `BrandLogo` (Vite) / `CrmBrandLogo` (Next) | `collapsed`, `layout` (`horizontal` \| `vertical`) | Borderless white SVG mark (`flowik-mark.svg`) + `Flowik` / `CRM` stack; mark-only when collapsed |
| **Sidebar Rail** | `deashbord.jpg`, `integrações.jpg` | `AppLayout` (Vite) / `AppShell` (Next) | `collapsed`, `navGroups` (`PRINCIPAL`, `OPERAÇÃO`, `OUTROS`, staff `ADMINISTRAÇÃO`) | Expanded `240px`, Collapsed `72px` with tooltips, inverse light active pill (`#FFFFFF` / `#0D0D12`), inverse circular collapse button on border, Mobile drawer |
| **Support Card ("Need Support?")** | `deashbord.jpg`, `acont.jpg`, `integrações.jpg` | Inline in `AppLayout` / `AppShell` | Dismissible per user (`localStorage` key `flowik:support-card-dismissed:<userId>`) | Inverse light surface (`#FFFFFF`), `Headphones` icon, `X` dismiss button, CTA `"Falar com o suporte"` |
| **User Footer Row & Menu** | `deashbord.jpg`, `acont.jpg` | Inline in `AppLayout` / `AppShell` | Avatar (photo or initials), name, email, inverse circular `>` button | Click opens popover `role="menu"` with `Meu perfil` (`/usuario`), `Configurações`, `Sair`; skeleton while loading |
| **Page Header** | `deashbord.jpg`, `integrações.jpg`, `acont.jpg` | `PageHeader` | `title`, `subtitle`, `actions`, `showUtilityIcons`, `onSearchClick`, `onNotificationsClick` | Search & Bell utility icon buttons wired via `ShellHeaderContext`, responsive stack on `< sm` |
| **Skeleton Primitives** | Phase 1 Spec | `SkeletonBlock`, `PageSkeleton`, `ShellSkeleton` | `className` | Geometric match to real shell/cards; `.crm-skeleton` shimmer respects `prefers-reduced-motion` |
| **Button** | `butons.jpg`, `deashbord.jpg`, `acont.jpg` | `FintechButton` | `variant`: `primary`, `contrast`, `secondary`, `ghost`, `danger`, `dangerOutline`; `size`: `sm`, `md`, `lg` | Default, Hover, Focus ring, Disabled (`opacity-50`), Loading spinner |
| **Select Account Card** | `butons.jpg`, `tipo de conta onbording...jpg` | `SelectAccountCard` | `selected`, `icon`, `title`, `description`, `onClick` | Default, Hover, Selected |
| **Password Indicator** | `butons.jpg` | `PasswordStrengthBar` | `password` (scores 0–4) | 4-bar indicator (Error, Warning, Success) |
| **Toggle Switch** | `butons.jpg`, `config.jpg`, `integrações.jpg` | `ToggleSwitch` | `checked`, `onChange`, `disabled`, `label` | `role="switch"`, token-driven tracks |
| **Status Badge** | `page 3.jpg`, `acont.jpg`, `integrações.jpg` | `StatusBadge` | `tone`: `success`, `warning`, `danger`, `info`, `neutral` | Soft tinted bg + high-contrast text |
| **Underline Tabs** | `integrações.jpg`, `acont.jpg`, `config.jpg` | `UnderlineTabs` | `tabs: { id, label, count? }[]`, `activeId`, `onChange` | Active `2px` bottom indicator |
| **Segmented Control** | `deashbord.jpg`, `page 3.jpg` | `SegmentedControl` | `options: { value, label }[]`, `value`, `onChange` | Track `--crm-surface-2`, active pill `--crm-primary-pill` |
| **Fintech Card** | `deashbord.jpg`, `acont.jpg`, `integrações.jpg` | `FintechCard` | `className`, `padding` | `rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]` |
| **Empty State** | `page 2.jpg` | `EmptyStateCard` | `icon`, `title`, `description`, `action` | Solid hairline card (no dashed border) with subtle framed icon |
| **Onboarding Pill Stepper** | `linguagem e residencia onbording.jpg` | `OnboardingPillStepper` | `steps`, `currentStep` | Completed, Current, Pending |
| **Qualification Gauge** | `deashbord.jpg` (`Spending Summary`) | `QualificationGauge` | `hot`, `warm`, `cold` | 28 discrete rounded SVG radial ticks, center total, 3-dot legend (no info banner) |
| **Dashboard Skeleton** | `deashbord.jpg` | `DashboardSkeleton` | — | Exact geometric match for toolbar, 3 Row-1 cards, bar chart, conversation list, and funnel card |
| **Support Modal** | `deashbord.jpg` | Inline in `AppLayout` / `AppShell` | `supportModalOpen` | Official WhatsApp (`+55 41 9885-0821`) & e-mail (`support@flowik.online`) |
| **Usuário Page & Skeleton** | `acont.jpg` | `UsuarioPage`, `UsuarioSkeleton` | Zod form, reauth modals, TOTP MFA, sessions, danger zone | Matches Settings > Account 8/4 layout |
| **Integrações Page & Skeleton** | `integrações.jpg` | `IntegracoesPage`, `IntegracoesSkeleton` | 10-app catalog, plan gating, live test modal, disconnect confirm | 4-col grid with green Connected pill & toggle |
| **Configurações Page & Skeleton** | `acont.jpg`, `config.jpg` | `ConfiguracoesPage`, `ConfiguracoesSkeleton` | 6 underline tabs including `Notificações` (no SMS) & `Plano e Cobrança` | Synced via `?tab=` query param |
| **Pagination Bar** | `page 3.jpg` (`30. Transactions`) | `PaginationBar` | `page`, `totalPages`, `totalItems`, `showingCount`, `onPageChange` | `Página X de Y`, `<`, ellipsis pages, active inverse pill, `>` |
| **Error State Card** | Phase 4 Spec | `ErrorStateCard` | `title`, `description`, `onRetry` | Clean dark/light error surface with `"Tentar novamente"` button |
| **Theme Switcher & Context** | Phase 6 Spec | `ThemeContext`, `PageHeader` toggle, `AppLayout` menu, `ConfiguracoesPage` (`Aparência`) | `theme`: `'dark'` \| `'light'`, persisted in `localStorage` (`flowik:crm-theme`) | No-flash head script; dark sidebar remains isolated via `--crm-sidebar-*`; `.crm-logo-mark-canvas` inverts white SVG mark on light canvas |

---

## Recent Removals (Phase 1 Correction Round)
- Removed `CampanhasPage.tsx` and `ChamadasPage.tsx` (routes `/campanhas` and `/chamadas` now redirect to `/dashboard`).
- Removed sidebar `"Plano profissional"` card (billing moves to Configurações > "Plano e Cobrança" in Phase 3).
- Removed personalized dashboard greeting (`"Bem-vindo de volta..."`).
- Removed `"sms_channel"` / `"voice_calls_ai"` from `config/plans.ts` and `"api:channels:sms"` / `"api:channels:voice"` from `config/access.ts`.
