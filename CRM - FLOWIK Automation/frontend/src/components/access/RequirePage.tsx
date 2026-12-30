import React from 'react'
import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAccess } from '@/contexts/AccessContext'
import { FintechButton, FintechCard, PageSkeleton } from '@/components/ui/fintech'
import { LockedPageGate } from './LockedPageGate'
import { TrialExpiredScreen } from './TrialExpiredScreen'

export function RequirePage({
  slug,
  children,
}: {
  slug: string
  children: React.ReactNode
}) {
  const { access, loading, isPageUnlocked, isRestrictedByAdmin } = useAccess()

  if (loading) {
    return <PageSkeleton />
  }

  if (access && isRestrictedByAdmin(slug)) {
    return (
      <div className="p-6 sm:p-10 max-w-xl mx-auto">
        <FintechCard className="py-12 px-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[var(--crm-warning-soft)] text-[var(--crm-warning)] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
              Acesso restrito pelo administrador
            </h2>
            <p className="text-[13px] text-[var(--crm-text-muted)]">
              {access.member_ativo === false
                ? 'Seu acesso a este workspace foi suspenso temporariamente.'
                : 'Seu perfil atual não tem permissão para visualizar esta página. Solicite acesso ao administrador da sua empresa.'}
            </p>
          </div>
          <Link to="/usuario">
            <FintechButton variant="contrast">Ir para Meu perfil</FintechButton>
          </Link>
        </FintechCard>
      </div>
    )
  }

  if (access && !isPageUnlocked(slug)) {
    if (access.acesso === 'bloqueado') {
      return <TrialExpiredScreen />
    }
    return (
      <div className="relative min-h-[calc(100vh-56px)] overflow-hidden">
        {/* Real underlying page subtly blurred through frosted glass, fading softly into the TrialBanner */}
        <div
          aria-hidden="true"
          inert
          className="pointer-events-none select-none opacity-60 blur-[6px] saturate-[0.9] max-h-[calc(100vh-56px)] overflow-hidden"
          style={{
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 64px, black 100%)',
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 64px, black 100%)',
          }}
        >
          {children}
        </div>
        <LockedPageGate slug={slug} overlay />
      </div>
    )
  }

  return <>{children}</>
}
