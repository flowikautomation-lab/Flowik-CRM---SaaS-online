export type NavigationGroupId = 'PRINCIPAL' | 'IA & AUTOMAÇÃO' | 'GESTÃO' | 'ADMINISTRAÇÃO'

export type NavigationIconName =
  | 'LayoutDashboard'
  | 'MessageSquare'
  | 'Mail'
  | 'Users'
  | 'Kanban'
  | 'SlidersHorizontal'
  | 'Target'
  | 'Calendar'
  | 'StickyNote'
  | 'Repeat'
  | 'Bot'
  | 'GitMerge'
  | 'Workflow'
  | 'Share2'
  | 'Clock'
  | 'Activity'
  | 'Radio'
  | 'Plug'
  | 'Package'
  | 'Handshake'
  | 'UserCheck'
  | 'BarChart3'
  | 'Gauge'
  | 'FileSearch'
  | 'CreditCard'
  | 'ShieldCheck'
  | 'Settings'
  | 'ShieldAlert'
  | 'MapPin'

export interface NavigationItem {
  slug: string
  label: string
  crmPath: string
  nextPath: string
  icon: NavigationIconName
  group: NavigationGroupId
  superAdminOnly?: boolean
  requiresSocialConnection?: boolean
  /** Optional nested subpages revealed on sidebar hover (desktop) or expand (mobile). */
  children?: NavigationItem[]
}

export interface NavigationGroup {
  id: NavigationGroupId
  title: NavigationGroupId
  superAdminOnly?: boolean
  items: NavigationItem[]
}

const INBOX_SUBITEMS: NavigationItem[] = [
  {
    slug: 'inbox',
    label: 'Inbox (Chat)',
    crmPath: '/inbox',
    nextPath: '/crm/inbox',
    icon: 'MessageSquare',
    group: 'PRINCIPAL',
  },
  {
    slug: 'emails',
    label: 'E-mails',
    crmPath: '/emails',
    nextPath: '/crm/emails',
    icon: 'Mail',
    group: 'PRINCIPAL',
  },
  {
    slug: 'activities',
    label: 'Activities (Transbordo)',
    crmPath: '/activities',
    nextPath: '/crm/activities',
    icon: 'Activity',
    group: 'PRINCIPAL',
  },
]

const LEADS_SUBITEMS: NavigationItem[] = [
  {
    slug: 'leads',
    label: 'Contatos & Leads',
    crmPath: '/leads',
    nextPath: '/crm/leads',
    icon: 'Users',
    group: 'PRINCIPAL',
  },
  {
    slug: 'pipeline',
    label: 'Pipeline',
    crmPath: '/pipeline',
    nextPath: '/crm/pipeline',
    icon: 'Kanban',
    group: 'PRINCIPAL',
  },
  {
    slug: 'funil',
    label: 'Funil',
    crmPath: '/funil',
    nextPath: '/crm/funil',
    icon: 'SlidersHorizontal',
    group: 'PRINCIPAL',
  },
  {
    slug: 'ofertas',
    label: 'Ofertas',
    crmPath: '/ofertas',
    nextPath: '/crm/ofertas',
    icon: 'Target',
    group: 'PRINCIPAL',
  },
]

const AGENDA_SUBITEMS: NavigationItem[] = [
  {
    slug: 'agenda',
    label: 'Agenda',
    crmPath: '/agenda',
    nextPath: '/crm/agenda',
    icon: 'Calendar',
    group: 'PRINCIPAL',
  },
  {
    slug: 'lembretes',
    label: 'Lembretes',
    crmPath: '/lembretes',
    nextPath: '/crm/lembretes',
    icon: 'StickyNote',
    group: 'PRINCIPAL',
  },
]

const AUTOMATION_SUBITEMS: NavigationItem[] = [
  {
    slug: 'followup',
    label: 'FollowUp',
    crmPath: '/followup',
    nextPath: '/crm/followup',
    icon: 'Repeat',
    group: 'IA & AUTOMAÇÃO',
  },
  {
    slug: 'automacoes-sociais',
    label: 'Automações Sociais',
    crmPath: '/automacoes-sociais',
    nextPath: '/crm/automacoes-sociais',
    icon: 'Share2',
    group: 'IA & AUTOMAÇÃO',
    requiresSocialConnection: true,
  },
]

export const NAVIGATION_TREE: NavigationItem[] = [
  // PRINCIPAL
  {
    slug: 'dashboard',
    label: 'Dashboard',
    crmPath: '/dashboard',
    nextPath: '/crm/dashboard',
    icon: 'LayoutDashboard',
    group: 'PRINCIPAL',
  },
  {
    slug: 'inbox',
    label: 'Inbox',
    crmPath: '/inbox',
    nextPath: '/crm/inbox',
    icon: 'MessageSquare',
    group: 'PRINCIPAL',
    children: INBOX_SUBITEMS,
  },
  {
    slug: 'leads',
    label: 'Contatos',
    crmPath: '/leads',
    nextPath: '/crm/leads',
    icon: 'Users',
    group: 'PRINCIPAL',
    children: LEADS_SUBITEMS,
  },
  {
    slug: 'agenda',
    label: 'Agenda',
    crmPath: '/agenda',
    nextPath: '/crm/agenda',
    icon: 'Calendar',
    group: 'PRINCIPAL',
    children: AGENDA_SUBITEMS,
  },

  // IA & AUTOMAÇÃO
  {
    slug: 'assistente',
    label: 'Assistente',
    crmPath: '/assistente',
    nextPath: '/crm/assistente',
    icon: 'Bot',
    group: 'IA & AUTOMAÇÃO',
  },
  {
    slug: 'agentes',
    label: 'Agentes',
    crmPath: '/roteadores',
    nextPath: '/crm/roteadores',
    icon: 'GitMerge',
    group: 'IA & AUTOMAÇÃO',
  },
  {
    slug: 'followup',
    label: 'FollowUp',
    crmPath: '/followup',
    nextPath: '/crm/followup',
    icon: 'Repeat',
    group: 'IA & AUTOMAÇÃO',
    children: AUTOMATION_SUBITEMS,
  },
  {
    slug: 'google-meu-negocio',
    label: 'Google Meu Negócio',
    crmPath: '/google-meu-negocio',
    nextPath: '/crm/google-meu-negocio',
    icon: 'MapPin',
    group: 'IA & AUTOMAÇÃO',
  },

  // GESTÃO
  {
    slug: 'integracoes',
    label: 'Integrações',
    crmPath: '/integracoes',
    nextPath: '/crm/integracoes',
    icon: 'Plug',
    group: 'GESTÃO',
  },
  {
    slug: 'equipe',
    label: 'Equipe',
    crmPath: '/equipe',
    nextPath: '/crm/equipe',
    icon: 'UserCheck',
    group: 'GESTÃO',
  },
  {
    slug: 'associados',
    label: 'Associados',
    crmPath: '/associados',
    nextPath: '/crm/associados',
    icon: 'Handshake',
    group: 'GESTÃO',
  },
  {
    slug: 'relatorios',
    label: 'Relatórios',
    crmPath: '/relatorios',
    nextPath: '/crm/relatorios',
    icon: 'BarChart3',
    group: 'GESTÃO',
  },
  {
    slug: 'consumo',
    label: 'Consumo',
    crmPath: '/consumo',
    nextPath: '/crm/consumo',
    icon: 'Gauge',
    group: 'GESTÃO',
  },
  {
    slug: 'configuracoes',
    label: 'Configurações',
    crmPath: '/configuracoes',
    nextPath: '/crm/configuracoes',
    icon: 'Settings',
    group: 'GESTÃO',
  },

  // ADMINISTRAÇÃO (platform super admin only)
  {
    slug: 'admin',
    label: 'Administração',
    crmPath: '/admin',
    nextPath: '/crm/admin',
    icon: 'ShieldAlert',
    group: 'ADMINISTRAÇÃO',
    superAdminOnly: true,
  },
]

// Flat list of every navigable route (used by search palette, titles, slugs)
export const NAVIGATION_ITEMS: NavigationItem[] = (() => {
  const seen = new Set<string>()
  const out: NavigationItem[] = []
  for (const item of NAVIGATION_TREE) {
    if (item.children && item.children.length > 0) {
      for (const child of item.children) {
        if (!seen.has(child.slug)) {
          seen.add(child.slug)
          out.push(child)
        }
      }
    } else if (!seen.has(item.slug)) {
      seen.add(item.slug)
      out.push(item)
    }
  }
  return out
})()

const GROUP_ORDER: NavigationGroupId[] = [
  'PRINCIPAL',
  'IA & AUTOMAÇÃO',
  'GESTÃO',
  'ADMINISTRAÇÃO',
]

export const NAVIGATION_GROUPS: NavigationGroup[] = GROUP_ORDER.map((groupId) => ({
  id: groupId,
  title: groupId,
  superAdminOnly: groupId === 'ADMINISTRAÇÃO' ? true : undefined,
  items: NAVIGATION_TREE.filter((item) => item.group === groupId),
}))

const ROUTE_TITLE_ALIASES: Record<string, string> = {
  '/contatos': 'Leads',
  '/usuario': 'Meu perfil',
  '/conexoes': 'Integrações',
  '/fluxos': 'FollowUp',
}

const ROUTE_SLUG_ALIASES: Record<string, string> = {
  '/contatos': 'leads',
  '/usuario': 'usuario',
  '/conexoes': 'integracoes',
  '/fluxos': 'followup',
}

export function getVisibleNavigationGroups(isSuperAdmin: boolean): NavigationGroup[] {
  return NAVIGATION_GROUPS.filter((group) => !group.superAdminOnly || isSuperAdmin).map(
    (group) => ({
      ...group,
      items: group.items.filter((item) => !item.superAdminOnly || isSuperAdmin),
    })
  )
}

export function getRouteTitle(crmPath: string): string {
  const found = NAVIGATION_ITEMS.find((item) => item.crmPath === crmPath)
  if (found) return found.label
  return ROUTE_TITLE_ALIASES[crmPath] || 'Flowik CRM'
}

export function getRouteSlug(crmPath: string): string | undefined {
  const found = NAVIGATION_ITEMS.find((item) => item.crmPath === crmPath)
  if (found) return found.slug
  return ROUTE_SLUG_ALIASES[crmPath]
}
