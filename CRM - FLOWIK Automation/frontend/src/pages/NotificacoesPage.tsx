import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  CheckCheck,
  Handshake,
  Mail,
  MessageSquare,
  RefreshCw,
  Repeat,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'
import { useMessageNotifications } from '@/hooks/useMessageNotifications'
import { supabase } from '@/lib/supabase'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  PageSkeleton,
  StatusBadge,
} from '@/components/ui/fintech'

type NotificationCategory =
  | 'inbox'
  | 'emails'
  | 'agenda'
  | 'activities'
  | 'followup'
  | 'ofertas'
  | 'associados'
  | 'relatorios'

interface UnifiedNotification {
  id: string
  category: NotificationCategory
  title: string
  description: string
  href: string
  severity: 'info' | 'success' | 'warning' | 'danger'
  createdAt: string
  read: boolean
}

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  inbox: {
    label: 'Inbox',
    icon: MessageSquare,
    tone: 'text-[#2563EB] bg-[#2563EB]/10 border-[#2563EB]/25',
  },
  emails: {
    label: 'E-mails',
    icon: Mail,
    tone: 'text-[#7C3AED] bg-[#7C3AED]/10 border-[#7C3AED]/25',
  },
  agenda: {
    label: 'Agenda',
    icon: Calendar,
    tone: 'text-[#0EA5E9] bg-[#0EA5E9]/10 border-[#0EA5E9]/25',
  },
  activities: {
    label: 'Activities',
    icon: Activity,
    tone: 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25',
  },
  followup: {
    label: 'FollowUp',
    icon: Repeat,
    tone: 'text-[#14B8A6] bg-[#14B8A6]/10 border-[#14B8A6]/25',
  },
  ofertas: {
    label: 'Tráfego & Funil',
    icon: Target,
    tone: 'text-[#6366F1] bg-[#6366F1]/10 border-[#6366F1]/25',
  },
  associados: {
    label: 'Associados',
    icon: Handshake,
    tone: 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25',
  },
  relatorios: {
    label: 'Relatórios Semanais',
    icon: BarChart3,
    tone: 'text-[#0284C7] bg-[#0284C7]/10 border-[#0284C7]/25',
  },
}

const CATEGORY_ORDER: NotificationCategory[] = [
  'inbox',
  'emails',
  'agenda',
  'activities',
  'followup',
  'ofertas',
  'associados',
  'relatorios',
]

function formatRelativeOrDate(iso: string): string {
  const ms = new Date(iso).getTime()
  if (Number.isNaN(ms)) return ''
  const diffMin = Math.round((Date.now() - ms) / 60000)
  if (diffMin >= 0 && diffMin < 1) return 'Agora'
  if (diffMin >= 1 && diffMin < 60) return `há ${diffMin} min`
  if (diffMin >= 60 && diffMin < 1440) return `há ${Math.floor(diffMin / 60)}h`
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function NotificacoesPage() {
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const orgId = currentTenant?.organization_id
  const tenantId = currentTenant?.id

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [items, setItems] = useState<UnifiedNotification[]>([])
  const [counts, setCounts] = useState<Record<NotificationCategory, number>>({
    inbox: 0,
    emails: 0,
    agenda: 0,
    activities: 0,
    followup: 0,
    ofertas: 0,
    associados: 0,
    relatorios: 0,
  })
  const [selectedCategory, setSelectedCategory] = useState<'all' | NotificationCategory>('all')
  const [onlyUnread, setOnlyUnread] = useState(false)

  const channelUidRef = useRef<string>(Math.random().toString(36).slice(2, 10))

  const messageNotifs = useMessageNotifications({
    tenantId,
    enableRealtime: false,
    onOpenContact: (cid) => navigate(`/inbox?contato=${cid}`),
    onOpenActivities: () => navigate('/activities'),
  })

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (!orgId) {
        setLoading(false)
        return
      }
      if (!silent) setRefreshing(true)
      try {
        const res = await fetch('/api/notifications', {
          credentials: 'same-origin',
          headers: { 'x-organization-id': orgId },
          cache: 'no-store',
        })
        if (!res.ok) throw new Error('Falha ao carregar notificações.')
        const json = (await res.json()) as {
          notifications?: UnifiedNotification[]
          countsByCategory?: Record<NotificationCategory, number>
        }
        setItems(json.notifications || [])
        if (json.countsByCategory) {
          setCounts(json.countsByCategory)
        }
      } catch (err) {
        if (!silent) toast.error(err instanceof Error ? err.message : 'Erro ao atualizar.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [orgId]
  )

  useEffect(() => {
    void loadNotifications(true)
  }, [loadNotifications])

  // Realtime updates across key CRM modules
  useEffect(() => {
    if (!tenantId) return
    const ch = supabase
      .channel(`unified-notifs-${tenantId}-${channelUidRef.current}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `tenant_id=eq.${tenantId}` },
        () => void loadNotifications(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activities', filter: `tenant_id=eq.${tenantId}` },
        () => void loadNotifications(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments', filter: `tenant_id=eq.${tenantId}` },
        () => void loadNotifications(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'follow_up_queue', filter: `tenant_id=eq.${tenantId}` },
        () => void loadNotifications(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'offer_sessions', filter: `tenant_id=eq.${tenantId}` },
        () => void loadNotifications(true)
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(ch)
    }
  }, [tenantId, loadNotifications])

  const markAllRead = async () => {
    if (!orgId) return
    setItems((prev) => prev.map((n) => ({ ...n, read: true })))
    messageNotifs.markAllRead()
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'x-organization-id': orgId,
      },
      body: JSON.stringify({ action: 'mark_all_read' }),
    })
    if (res.ok) toast.success('Todas as notificações marcadas como lidas.')
  }

  const handleOpenItem = async (item: UnifiedNotification) => {
    if (!item.read && orgId) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)))
      void fetch('/api/notifications', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({ action: 'mark_read', id: item.id }),
      }).catch(() => undefined)
    }
    navigate(item.href)
  }

  const unreadCount = useMemo(() => items.filter((i) => !i.read).length, [items])

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false
      if (onlyUnread && item.read) return false
      return true
    })
  }, [items, selectedCategory, onlyUnread])

  if (loading) return <PageSkeleton />

  return (
    <div className="p-5 sm:p-8 max-w-5xl mx-auto space-y-6">
      <PageHeader
        title="Notificações"
        subtitle="Central unificada de alertas do Inbox, Agenda, Activities, FollowUp, Tráfego & Funil, Associados e Relatórios Semanais."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FintechButton
              variant="secondary"
              size="sm"
              onClick={messageNotifs.toggleSoundMuted}
            >
              {messageNotifs.soundMuted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4 text-[var(--crm-accent)]" />
              )}
              <span>{messageNotifs.soundMuted ? 'Som mudo' : 'Som ativo'}</span>
            </FintechButton>
            <FintechButton
              variant="secondary"
              size="sm"
              loading={refreshing}
              onClick={() => void loadNotifications(false)}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Atualizar</span>
            </FintechButton>
            {unreadCount > 0 && (
              <FintechButton variant="primary" size="sm" onClick={() => void markAllRead()}>
                <CheckCheck className="w-4 h-4" />
                <span>Marcar todas como lidas</span>
              </FintechButton>
            )}
          </div>
        }
      />

      {/* Category filters */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
              : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)]'
          }`}
        >
          Todas ({items.length})
        </button>
        {CATEGORY_ORDER.map((cat) => {
          const meta = CATEGORY_META[cat]
          const Icon = meta.icon
          const active = selectedCategory === cat
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
                  : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{meta.label}</span>
              <span className="tabular-nums opacity-75">{counts[cat] || 0}</span>
            </button>
          )
        })}

        <label className="ml-auto inline-flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
            className="w-3.5 h-3.5 accent-[#2563EB]"
          />
          Somente não lidas ({unreadCount})
        </label>
      </div>

      {/* Browser notification opt-in banner */}
      {messageNotifs.browserPermission === 'default' && (
        <FintechCard className="p-4 flex flex-wrap items-center justify-between gap-3 border-[var(--crm-accent)]/30 bg-[var(--crm-accent-soft)]">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold text-[var(--crm-text)]">
              Ativar notificações fora do aplicativo
            </p>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Receba alertas com som mesmo quando estiver em outra aba ou janela.
            </p>
          </div>
          <FintechButton
            variant="primary"
            size="sm"
            onClick={() => void messageNotifs.requestBrowserPermission()}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Permitir alertas</span>
          </FintechButton>
        </FintechCard>
      )}

      {/* List */}
      <FintechCard className="overflow-hidden p-0">
        {visibleItems.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-2">
            <Bell className="w-8 h-8 mx-auto text-[var(--crm-text-subtle)] opacity-60" />
            <p className="text-[14px] font-semibold text-[var(--crm-text)]">
              Nenhuma notificação neste filtro
            </p>
            <p className="text-[12.5px] text-[var(--crm-text-muted)]">
              Assim que chegarem novas mensagens, reuniões, transbordos da IA, follow-ups ou relatórios, eles aparecerão aqui.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--crm-border)]">
            {visibleItems.map((item) => {
              const meta = CATEGORY_META[item.category]
              const Icon = meta.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleOpenItem(item)}
                  className={`w-full text-left px-5 py-4 flex items-start gap-3.5 transition-colors cursor-pointer hover:bg-[var(--crm-surface-2)]/70 ${
                    item.read ? 'opacity-70' : 'bg-[var(--crm-surface)]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.tone}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {!item.read && (
                          <span className="w-2 h-2 rounded-full bg-[var(--crm-accent)] shrink-0" />
                        )}
                        <p className="text-[13.5px] font-semibold text-[var(--crm-text)] truncate">
                          {item.title}
                        </p>
                      </div>
                      <span className="text-[11px] tabular-nums text-[var(--crm-text-subtle)] shrink-0">
                        {formatRelativeOrDate(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[var(--crm-text-muted)] line-clamp-2">
                      {item.description}
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <StatusBadge
                        tone={
                          item.severity === 'danger'
                            ? 'danger'
                            : item.severity === 'warning'
                              ? 'warning'
                              : item.severity === 'success'
                                ? 'success'
                                : 'neutral'
                        }
                      >
                        {meta.label}
                      </StatusBadge>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </FintechCard>
    </div>
  )
}

export default NotificacoesPage
