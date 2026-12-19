# FLOWIK CRM — Component Inventory (`COMPONENTS.md`)

> Mapped from *Fintech Dashboard UI Kit* (`Design CRM/*.jpg`) to reusable dark-theme React components in both the Vite CRM (`CRM - FLOWIK Automation/frontend/src/components/ui/fintech.tsx`) and Next.js authenticated CRM routes (`src/components/crm/fintech-ui.tsx`).

| Figma Component | Reference Image | Code Component | Key Props / Variants | States |
|---|---|---|---|---|
| **Sidebar Rail** | `deashbord.jpg`, `integrações.jpg` | `AppLayout` (Vite) / `AppShell` (Next) | `collapsed`, `navGroups`, bottom Plan card, user row | Expanded `240px`, Collapsed `72px`, Active white pill (`#F8F9FB` / `#0D0D12`), Mobile drawer |
| **Page Header** | `deashbord.jpg`, `integrações.jpg`, `acont.jpg` | `PageHeader` | `title`, `subtitle`, `actions` | Responsive stack on `< sm`, inline on `sm+` |
| **Button** | `butons.jpg`, `deashbord.jpg`, `acont.jpg` | `FintechButton` | `variant`: `primary`, `contrast`, `secondary`, `ghost`, `danger`, `dangerOutline`; `size`: `sm`, `md`, `lg` | Default, Hover, Focus ring (`#2563EB`), Disabled (`opacity-50`), Loading spinner |
| **Input Field** | `forms.jpg` | `FintechInput` | `label`, `hint`, `error`, `leftIcon`, `rightSlot`, `type` | Default, Focus (`border-[#2563EB]`), Error (`border-[#DF1C41]`), Disabled |
| **Select Account Card** | `butons.jpg`, `tipo de conta onbording...jpg` | `SelectAccountCard` | `selected`, `icon`, `title`, `description`, `onClick` | Default, Hover, Selected (`border-[#F8F9FB]` + check tile) |
| **Password Indicator** | `butons.jpg` | `PasswordStrengthBar` | `password` (scores 0–4) | 4-bar indicator (Error `#DF1C41`, Warning `#FFBD4C`, Success `#40C4AA`) |
| **Dropdown / Select** | `downs.jpg` | Native `<select>` / custom styled `.crm-input` | Dark `#1A1B25` surface, `#272835` border | Default, Focus, Disabled |
| **Toggle Switch** | `butons.jpg`, `config.jpg`, `integrações.jpg` | `ToggleSwitch` | `checked`, `onChange`, `disabled`, `label` | `role="switch"`, Active `#40C4AA` track, Inactive `#272835` track |
| **Status Badge** | `page 3.jpg`, `acont.jpg`, `integrações.jpg` | `StatusBadge` | `tone`: `success`, `warning`, `danger`, `info`, `neutral` | Soft tinted bg + high-contrast text |
| **Underline Tabs** | `integrações.jpg`, `acont.jpg`, `config.jpg` | `UnderlineTabs` | `tabs: { id, label, count? }[]`, `activeId`, `onChange` | Active `2px` bottom indicator (`#F8F9FB`) |
| **Segmented Control** | `deashbord.jpg`, `page 3.jpg` | `SegmentedControl` | `options: { value, label }[]`, `value`, `onChange` | Track `#1A1B25`, active pill `#272835` / `#F8F9FB` |
| **Fintech Card** | `deashbord.jpg`, `acont.jpg`, `integrações.jpg` | `FintechCard` | `className`, `padding` | `rounded-2xl border border-[#272835] bg-[#14161F]` |
| **Integration Card** | `integrações.jpg` | Inline grid in `ConexoesPage` & `IntegrationsManager` | Brand tile `44×44`, top-right action, `Connect`/`Connected` button + `ToggleSwitch` | Connected (`#40C4AA`), Error (`#ED8296`), Disconnected |
| **Data Table** | `page 3.jpg` | Styled `<table>` inside `FintechCard` | `border-b border-[#272835]`, `tabular-nums`, sticky header on overflow | Default, Hover row (`#1A1B25`), Empty |
| **Empty State** | `page 2.jpg` | `EmptyStateCard` | `icon`, `title`, `description`, `action` | Centered sober card with subtle wireframe icon |
| **Onboarding Pill Stepper** | `linguagem e residencia onbording.jpg` | `OnboardingPillStepper` | `steps`, `currentIndex` | Completed (`#40C4AA` check), Current (`border-[#F8F9FB]`), Pending |
| **Dashboard Charts** | `deashbord.jpg` | Recharts (`PieChart` semi-circle gauge, grouped `BarChart`) | Dark tooltip `#1A1B25` / border `#353849`, `#272835` gridlines | ResponsiveContainer, `tabular-nums` |

---

## Extrapolations & Adaptations Documented

1. **Dark-theme elevation:** Figma's light-mode card shadows (`0 2px 8px rgba(0,0,0,0.04)`) are converted into `1px solid #272835` borders + surface stepping (`#0D0D12` → `#14161F` → `#1A1B25`).
2. **Icons:** Uses `lucide-react` (`1.75px` stroke, consistent geometric line icons) as the closest open-source match to the UI kit's icon style. No `Sparkles` / magic-wand AI icons are used.
3. **Onboarding Annual Revenue Step:** Per user instructions in `tipo de conta onbording, use essa como referencia para uma seção de faturamento anual da empresa.jpg`, the `SelectAccountCard` screen pattern is used for selecting company annual revenue (`faturamentoAnual`).
4. **Sober AI Naming:** AI capabilities remain functional under sober operational names (`Assistente`, `Agentes`, `Ligações`) with zero decorative gradients or glowing badges.
