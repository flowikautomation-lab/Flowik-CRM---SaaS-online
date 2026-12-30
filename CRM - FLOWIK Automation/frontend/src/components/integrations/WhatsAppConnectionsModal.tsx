import { useEffect } from 'react'
import { MessageCircle, X } from 'lucide-react'
import { ConexoesPage } from '@/pages/ConexoesPage'

interface WhatsAppConnectionsModalProps {
  open: boolean
  onClose: () => void
  onChanged?: () => void
}

export function WhatsAppConnectionsModal({
  open,
  onClose,
  onChanged,
}: WhatsAppConnectionsModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
        onChanged?.()
      }
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose, onChanged])

  if (!open) return null

  const handleClose = () => {
    onClose()
    onChanged?.()
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Conexões WhatsApp"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1120px] max-h-[90vh] flex flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-bg)] shadow-[0_32px_96px_rgba(0,0,0,0.45)] overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-[var(--crm-border)] bg-[var(--crm-surface)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#25D366] text-[#0D0D12] flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] sm:text-[18px] font-semibold text-[var(--crm-text)] truncate">
                Conexões WhatsApp
              </h2>
              <p className="text-[12px] sm:text-[13px] text-[var(--crm-text-muted)] truncate">
                Conecte via QR Code, nomeie aparelhos, roteie para equipes ou integre APIs externas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar conexões WhatsApp"
            className="w-9 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-border)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6">
          <ConexoesPage embedded />
        </div>
      </div>
    </div>
  )
}
