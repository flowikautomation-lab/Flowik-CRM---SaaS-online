import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Calendar, ChevronRight, Handshake, Target } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { FintechCard } from '@/components/ui/fintech'

interface DashboardQuickOverviewProps {
  tenantId?: string | null
  organizationId?: string | null
}

interface QuickSummary {
  pendingActivities: number
  upcomingEvents: number
  nextEventTitle: string | null
  nextEventDate: string | null
  activeOffers: number
  offerSessions: number
  affiliateEnrolled: boolean
  affiliateClicks: number
  affiliateAvailableCents: number
}

function formatBrlFromCents(cents: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    (cents || 0) / 100
  )
}

export function DashboardQuickOverview({
  tenantId,
  organizationId,
}: DashboardQuickOverviewProps) {
  const [summary, setSummary] = useState<QuickSummary>({
    pendingActivities: 0,
    upcomingEvents: 0,
    nextEventTitle: null,
    nextEventDate: null,
    activeOffers: 0,
    offerSessions: 0,
    affiliateEnrolled: false,
    affiliateClicks: 0,
    affiliateAvailableCents: 0,
  })

  useEffect(() => {
    if (!tenantId) return
    let active = true
    const nowIso = new Date().toISOString()

    const load = async () => {
      try {
        const sb = supabase as unknown as {
          from: (t: string) => {
            select: (cols: string, opts?: Record<string, unknown>) => {
              eq: (c: string, v: unknown) => {
                eq: (c2: string, v2: unknown) => Promise<{ count?: number | null; data?: unknown[] | null }>
                gte: (c2: string, v2: unknown) => {
                  order: (col: string, opts: { ascending: boolean }) => {
                    limit: (n: number) => Promise<{ count?: number | null; data?: Array<Record<string, unknown>> | null }>
                  }
                }
              }
            }
          }
        }

        const [actRes, agRes, offersRes, sessionsRes, affRes] = await Promise.all([
          sb
            .from('activities')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('completed', false),
          sb
            .from('appointments')
            .select('id, titulo, inicio', { count: 'exact' })
            .eq('tenant_id', tenantId)
            .gte('inicio', nowIso)
            .order('inicio', { ascending: true })
            .limit(1),
          sb
            .from('offers')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('ativo', true),
          (supabase as unknown as {
            from: (t: string) => {
              select: (cols: string, opts?: Record<string, unknown>) => {
                eq: (c: string, v: unknown) => Promise<{ count?: number | null }>
              }
            }
          })
            .from('offer_sessions')
            .select('id', { count: 'exact', head: true })
            .eq('tenant_id', tenantId),
          organizationId
            ? fetch('/api/affiliates', {
                credentials: 'include',
                headers: { 'x-organization-id': organizationId },
                cache: 'no-store',
              })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
        ])

        if (!active) return
        const nextEv = Array.isArray(agRes?.data) && agRes.data[0] ? agRes.data[0] : null
        const affData = affRes as {
          enrolled?: boolean
          metrics?: { totalClicks?: number; availableCents?: number }
        } | null

        setSummary({
          pendingActivities: Number(actRes?.count ?? 0),
          upcomingEvents: Number(agRes?.count ?? 0),
          nextEventTitle: typeof nextEv?.titulo === 'string' ? nextEv.titulo : null,
          nextEventDate:
            typeof nextEv?.inicio === 'string'
              ? new Date(nextEv.inicio).toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : null,
          activeOffers: Number(offersRes?.count ?? 0),
          offerSessions: Number(sessionsRes?.count ?? 0),
          affiliateEnrolled: Boolean(affData?.enrolled),
          affiliateClicks: Number(affData?.metrics?.totalClicks ?? 0),
          affiliateAvailableCents: Number(affData?.metrics?.availableCents ?? 0),
        })
      } catch {
        // non-blocking dashboard summary
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [tenantId, organizationId])

  const cards = [
    {
      to: '/activities',
      title: 'Activities',
      icon: Activity,
      value:
        summary.pendingActivities > 0
          ? `${summary.pendingActivities} pendente${summary.pendingActivities === 1 ? '' : 's'}`
          : 'Tudo em dia',
      subtitle:
        summary.pendingActivities > 0
          ? 'A IA solicitou apoio humano em atendimentos.'
          : 'Nenhuma solicitação de apoio aberta.',
      accent:
        summary.pendingActivities > 0
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-600 dark:text-emerald-400',
    },
    {
      to: '/agenda',
      title: 'Agenda',
      icon: Calendar,
      value: `${summary.upcomingEvents} próximo${summary.upcomingEvents === 1 ? '' : 's'}`,
      subtitle: summary.nextEventTitle
        ? `${summary.nextEventTitle}${summary.nextEventDate ? ` · ${summary.nextEventDate}` : ''}`
        : 'Nenhum compromisso futuro agendado.',
      accent: 'text-[#2563EB]',
    },
    {
      to: '/trafego-funil',
      title: 'Tráfego & Funil',
      icon: Target,
      value: `${summary.activeOffers} ativa${summary.activeOffers === 1 ? '' : 's'}`,
      subtitle: `${summary.offerSessions} visita${summary.offerSessions === 1 ? '' : 's'} rastreada${summary.offerSessions === 1 ? '' : 's'} no funil.`,
      accent: 'text-violet-600 dark:text-violet-400',
    },
    {
      to: '/associados',
      title: 'Associados',
      icon: Handshake,
      value: summary.affiliateEnrolled
        ? formatBrlFromCents(summary.affiliateAvailableCents)
        : '20% + 5%',
      subtitle: summary.affiliateEnrolled
        ? `${summary.affiliateClicks} clique(s) no seu link exclusivo.`
        : 'Ative seu link e ganhe indicando empresas.',
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <Link key={card.to} to={card.to} className="group block">
            <FintechCard className="h-full flex flex-col justify-between gap-3 hover:border-[var(--crm-border-strong)] transition-colors">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
                  <span className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
                    {card.title}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--crm-text-subtle)] group-hover:text-[var(--crm-text)] group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>

              <div className="space-y-0.5">
                <p className="text-[18px] font-semibold text-[var(--crm-text)] tabular-nums">
                  {card.value}
                </p>
                <p className="text-[12px] text-[var(--crm-text-muted)] line-clamp-1">
                  {card.subtitle}
                </p>
              </div>
            </FintechCard>
          </Link>
        )
      })}
    </div>
  )
}
