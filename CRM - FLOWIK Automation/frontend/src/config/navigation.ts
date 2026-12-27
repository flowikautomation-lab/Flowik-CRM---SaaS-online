export type NavigationGroupId = 'PRINCIPAL' | 'OPERAÇÃO' | 'OUTROS' | 'ADMINISTRAÇÃO'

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

export interface NavigationItem {
  slug: string
  label: string
  crmPath: string
  nextPath: string
  icon: NavigationIconName
  group: NavigationGroupId
  superAdminOnly?: boolean
  requiresSocialConnection?: boolean
}

export interface NavigationGroup {
  id: NavigationGroupId
  title: NavigationGroupId
  superAdminOnly?: boolean
  items: NavigationItem[]
}

export const NAVIGATION_ITEMS: NavigationItem[] = [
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
    slug: 'leads',
    label: 'Leads',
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

  // OPERAÇÃO
  {
    slug: 'assistente',
    label: 'Assistente',
    crmPath: '/assistente',
    nextPath: '/crm/assistente',
    icon: 'Bot',
    group: 'OPERAÇÃO',
  },
  {
    slug: 'agentes',
    label: 'Agentes',
    crmPath: '/roteadores',
    nextPath: '/crm/roteadores',
    icon: 'GitMerge',
    group: 'OPERAÇÃO',
  },
  {
    slug: 'fluxos',
    label: 'Fluxos',
    crmPath: '/fluxos',
    nextPath: '/crm/fluxos',
    icon: 'Workflow',
    group: 'OPERAÇÃO',
  },
  {
    slug: 'automacoes-sociais',
    label: 'Automações Sociais',
    crmPath: '/automacoes-sociais',
    nextPath: '/crm/automacoes-sociais',
    icon: 'Share2',
    group: 'OPERAÇÃO',
    requiresSocialConnection: true,
  },
  {
    slug: 'followup',
    label: 'FollowUp',
    crmPath: '/followup',
    nextPath: '/crm/followup',
    icon: 'Repeat',
    group: 'OPERAÇÃO',
  },
  {
    slug: 'activities',
    label: 'Activities',
    crmPath: '/activities',
    nextPath: '/crm/activities',
    icon: 'Activity',
    group: 'OPERAÇÃO',
  },

  // OUTROS
  {
    slug: 'integracoes',
    label: 'Integrações',
    crmPath: '/integracoes',
    nextPath: '/crm/integracoes',
    icon: 'Plug',
    group: 'OUTROS',
  },
  {
    slug: 'equipe',
    label: 'Equipe',
    crmPath: '/equipe',
    nextPath: '/crm/equipe',
    icon: 'UserCheck',
    group: 'OUTROS',
  },
  {
    slug: 'associados',
    label: 'Associados',
    crmPath: '/associados',
    nextPath: '/crm/associados',
    icon: 'Handshake',
    group: 'OUTROS',
  },
  {
    slug: 'relatorios',
    label: 'Relatórios',
    crmPath: '/relatorios',
    nextPath: '/crm/relatorios',
    icon: 'BarChart3',
    group: 'OUTROS',
  },
  {
    slug: 'consumo',
    label: 'Consumo',
    crmPath: '/consumo',
    nextPath: '/crm/consumo',
    icon: 'Gauge',
    group: 'OUTROS',
  },
  {
    slug: 'configuracoes',
    label: 'Configurações',
    crmPath: '/configuracoes',
    nextPath: '/crm/configuracoes',
    icon: 'Settings',
    group: 'OUTROS',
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

const GROUP_ORDER: NavigationGroupId[] = ['PRINCIPAL', 'OPERAÇÃO', 'OUTROS', 'ADMINISTRAÇÃO']

export const NAVIGATION_GROUPS: NavigationGroup[] = GROUP_ORDER.map((groupId) => ({
  id: groupId,
  title: groupId,
  superAdminOnly: groupId === 'ADMINISTRAÇÃO' ? true : undefined,
  items: NAVIGATION_ITEMS.filter((item) => item.group === groupId),
}))

const ROUTE_TITLE_ALIASES: Record<string, string> = {
  '/contatos': 'Leads',
  '/usuario': 'Meu perfil',
  '/conexoes': 'Integrações',
}

const ROUTE_SLUG_ALIASES: Record<string, string> = {
  '/contatos': 'leads',
  '/usuario': 'usuario',
  '/conexoes': 'integracoes',
}

/**
 * Returns the full navigation menu for EVERY workspace role (owner, admin, agente).
 * Plan locks are applied visually and enforced on routes/DB; never filter menu by role.
 * The sole exception is the platform-only `/admin` section for super admins.
 */
export function getVisibleNavigationGroups(isSuperAdmin: boolean): NavigationGroup[] {
  return NAVIGATION_GROUPS.filter((group) => !group.superAdminOnly || isSuperAdmin).map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.superAdminOnly || isSuperAdmin),
  }))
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
