import React from 'react'
import { useAccess } from '@/contexts/AccessContext'
import { PageSkeleton } from '@/components/ui/fintech'
import { LockedPageGate } from './LockedPageGate'
import { TrialExpiredScreen } from './TrialExpiredScreen'

export function RequirePage({
  slug,
  children,
}: {
  slug: string
  children: React.ReactNode
}) {
  const { access, loading, isPageUnlocked } = useAccess()

  if (loading) {
    return <PageSkeleton />
  }

  if (access && !isPageUnlocked(slug)) {
    if (access.acesso === 'bloqueado') {
      return <TrialExpiredScreen />
    }
    return <LockedPageGate slug={slug} />
  }

  return <>{children}</>
}
