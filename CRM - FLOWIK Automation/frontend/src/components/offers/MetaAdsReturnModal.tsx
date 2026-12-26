import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Sparkles, X } from 'lucide-react'
import { FintechButton } from '@/components/ui/fintech'
import type { ReturnModalState } from './types'

interface MetaAdsReturnModalProps {
  state: ReturnModalState | null
  onClose: () => void
  onRetryConnect: () => void
  onTriggerSync: () => void
}

export function MetaAdsReturnModal({
  state,
  onClose,
  onRetryConnect,
  onTriggerSync,
}: MetaAdsReturnModalProps) {
  return (
    <AnimatePresence>
      {state?.open && (
        <motion.div
          key="meta-ads-return-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <motion.div
            key="meta-ads-return-card"
            role="dialog"
            aria-modal="true"
            aria-label={
              state.status === 'success'
                ? 'Meta Ads conectado com sucesso'
                : 'Erro ao conectar Meta Ads'
            }
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {state.status === 'success' ? (
                  <div className="w-11 h-11 rounded-xl bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] flex items-center justify-center shrink-0">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <h3 className="text-[17px] font-semibold text-[var(--crm-text)]">
                    {state.status === 'success'
                      ? 'Meta Ads conectado'
                      : state.errorTitle || 'Falha na conexão com Meta Ads'}
                  </h3>
                  {state.status === 'success' && state.accountName && (
                    <p className="text-[13px] text-[var(--crm-text-muted)]">
                      Conta vinculada: <strong className="text-[var(--crm-text)]">{state.accountName}</strong>
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {state.status === 'success' ? (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-4 space-y-2">
                {state.syncState === 'syncing' ? (
                  <div className="flex items-center gap-2.5 text-[13px] text-[var(--crm-text)]">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--crm-accent)] shrink-0" />
                    <span>Importando campanhas, públicos e criativos ativos automaticamente...</span>
                  </div>
                ) : state.syncState === 'done' ? (
                  <div className="flex items-start gap-2.5 text-[13px] text-[var(--crm-text)]">
                    <Sparkles className="w-4 h-4 text-[var(--crm-success-text)] shrink-0 mt-0.5" />
                    <span>
                      <strong>{state.syncedCount ?? 0}</strong> anúncio(s) sincronizado(s) (
                      <strong>{state.activeCount ?? 0}</strong> ativo(s)) com públicos, UTMs e meta tags enriquecidos.
                    </span>
                  </div>
                ) : state.syncState === 'error' ? (
                  <p className="text-[13px] text-[var(--crm-warning)]">
                    Conta conectada, mas a sincronização inicial retornou um aviso:{' '}
                    {state.syncError || 'tente sincronizar novamente.'}
                  </p>
                ) : (
                  <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Sua conta de anúncios está pronta para importar campanhas, públicos e acompanhar o funil neural ao vivo.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[rgba(223,28,65,0.25)] bg-[var(--crm-danger-soft)] p-4 text-[13px] leading-[19px] text-[var(--crm-danger-text)]">
                {state.errorMessage ||
                  'Não foi possível concluir a autorização com a Meta. Verifique suas permissões de conta e tente novamente.'}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              {state.status === 'success' ? (
                <>
                  <FintechButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={state.syncState === 'syncing'}
                    onClick={onTriggerSync}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sincronizar agora
                  </FintechButton>
                  <FintechButton type="button" variant="contrast" size="sm" onClick={onClose}>
                    Explorar funil
                  </FintechButton>
                </>
              ) : (
                <>
                  <FintechButton type="button" variant="secondary" size="sm" onClick={onClose}>
                    Fechar
                  </FintechButton>
                  <FintechButton type="button" variant="contrast" size="sm" onClick={onRetryConnect}>
                    Tentar novamente
                  </FintechButton>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
