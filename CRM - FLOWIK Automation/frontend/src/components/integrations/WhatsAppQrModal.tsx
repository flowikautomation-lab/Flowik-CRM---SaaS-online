import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { FintechButton, SkeletonBlock, StatusBadge } from '@/components/ui/fintech'
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react'
import {
  WHATSAPP_GENERIC_ERROR,
  WHATSAPP_INSTRUCTIONS,
  WHATSAPP_INSTRUCTION_SUMMARY,
  WHATSAPP_QR_DEFAULT_TTL_SECONDS,
  WHATSAPP_RISK_ACK_TEXT,
  WHATSAPP_RISK_ACK_VERSION,
  deriveInitialViewFromSession,
  formatConnectedDatePtBr,
  formatMaskedPhoneClient,
  mapApiFailureToFriendlyMessage,
  mapRealtimeStatusToServerStatus,
  type SafeWhatsAppSession,
  type WhatsAppErrorKind,
  type WhatsAppModalViewState,
} from '@/components/integrations/whatsapp-modal-state'

export interface WhatsAppQrModalProps {
  open: boolean
  onClose: () => void
  canManage: boolean
  workspaceId: string | null
  tenantId: string | null
  isStaff?: boolean
  forceNew?: boolean
  displayName?: string
  assignedTeamId?: string | null
  memberMode?: boolean
  onStatusChanged?: (connected: boolean) => void
  onOpenStaffMetaApi?: () => void
}

const BROADCAST_CHANNEL_NAME = 'flowik:whatsapp-session'
const STATUS_POLL_INTERVAL_MS = 4_000

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('qr_decode_failed'))
    img.src = src
  })
}

export function WhatsAppQrModal({
  open,
  onClose,
  canManage,
  workspaceId,
  tenantId,
  isStaff = false,
  forceNew = false,
  displayName,
  assignedTeamId,
  memberMode = false,
  onStatusChanged,
  onOpenStaffMetaApi,
}: WhatsAppQrModalProps) {
  const [viewState, setViewState] = useState<WhatsAppModalViewState>('checking')
  const [session, setSession] = useState<SafeWhatsAppSession | null>(null)
  const [riskChecked, setRiskChecked] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [qrSrc, setQrSrc] = useState<string | null>(null)
  const [loadingLabel, setLoadingLabel] = useState('Verificando sessão do WhatsApp...')
  const [secondsLeft, setSecondsLeft] = useState(WHATSAPP_QR_DEFAULT_TTL_SECONDS)
  const [refreshingQr, setRefreshingQr] = useState(false)
  const [qrCooldown, setQrCooldown] = useState(false)
  const [errorState, setErrorState] = useState<{ kind: WhatsAppErrorKind; message: string }>({
    kind: 'generic',
    message: WHATSAPP_GENERIC_ERROR,
  })
  const [testingStatus, setTestingStatus] = useState(false)
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; message: string } | null>(null)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')

  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const inFlightActionRef = useRef(false)
  const qrInFlightRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const activeBlobUrlRef = useRef<string | null>(null)
  const broadcastRef = useRef<BroadcastChannel | null>(null)
  const cooldownTimerRef = useRef<number | null>(null)
  const qrRetryTimerRef = useRef<number | null>(null)
  const autoRestartedSessionRef = useRef<string | null>(null)
  const onStatusChangedRef = useRef(onStatusChanged)
  onStatusChangedRef.current = onStatusChanged
  const sessionRef = useRef(session)
  sessionRef.current = session
  const viewStateRef = useRef(viewState)
  viewStateRef.current = viewState

  const showStaffMetaLink = Boolean(
    isStaff && import.meta.env.VITE_ENABLE_META_CLOUD_API_STAFF === 'true' && onOpenStaffMetaApi
  )

  const buildHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => ({
      ...(workspaceId ? { 'x-organization-id': workspaceId } : {}),
      ...(extra ?? {}),
    }),
    [workspaceId]
  )

  const revokeBlobIfOwned = useCallback((url: string | null) => {
    if (url && url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url)
      } catch {
        // ignore revoke error
      }
    }
  }, [])

  const clearQrImage = useCallback(() => {
    if (activeBlobUrlRef.current) {
      revokeBlobIfOwned(activeBlobUrlRef.current)
      activeBlobUrlRef.current = null
    }
    setQrSrc(null)
  }, [revokeBlobIfOwned])

  const emitBroadcast = useCallback((event: 'session_started' | 'connected' | 'disconnected') => {
    try {
      broadcastRef.current?.postMessage({ event, workspaceId })
    } catch {
      // BroadcastChannel unsupported or closed
    }
  }, [workspaceId])

  const announce = useCallback((message: string) => {
    setLiveAnnouncement('')
    window.requestAnimationFrame(() => {
      setLiveAnnouncement(message)
    })
  }, [])

  const transitionToConnected = useCallback(
    (nextSession?: SafeWhatsAppSession | null) => {
      clearQrImage()
      const wasConnected = viewStateRef.current === 'connected'
      if (nextSession) {
        setSession(nextSession)
      } else {
        setSession((prev) => (prev ? { ...prev, status: 'connected' } : prev))
      }
      if (!wasConnected) {
        setConfirmDisconnect(false)
        setTestFeedback(null)
        setViewState('connected')
        announce('WhatsApp conectado com sucesso.')
        onStatusChangedRef.current?.(true)
      }
    },
    [announce, clearQrImage]
  )

  const transitionToRiskAck = useCallback(
    (notifyParent = false) => {
      clearQrImage()
      setConfirmDisconnect(false)
      setTestFeedback(null)
      setRiskChecked(false)
      setViewState('risk_ack')
      announce('Confirme a ciência de risco para gerar o código QR.')
      if (notifyParent) {
        onStatusChangedRef.current?.(false)
      }
    },
    [announce, clearQrImage]
  )

  const fetchQr = useCallback(
    async (opts?: {
      background?: boolean
      sessionId?: string | null
      reason?: 'initial' | 'refresh' | 'expired' | 'manual'
      retryAttempt?: number
      riskAckAt?: string | null
    }) => {
      if (qrInFlightRef.current) return
      qrInFlightRef.current = true
      const isBackground = Boolean(opts?.background)
      const retryAttempt = opts?.retryAttempt ?? 0
      if (qrRetryTimerRef.current) {
        window.clearTimeout(qrRetryTimerRef.current)
        qrRetryTimerRef.current = null
      }

      if (isBackground) {
        setRefreshingQr(true)
      } else {
        setViewState('loading_qr')
        setLoadingLabel(
          retryAttempt === 0
            ? 'Gerando código QR...'
            : `Preparando sessão do WhatsApp (tentativa ${retryAttempt + 1} de 4)...`
        )
        announce('Gerando código QR do WhatsApp.')
      }

      const controller = new AbortController()
      abortRef.current = controller

      try {
        const params = new URLSearchParams()
        if (opts?.sessionId) params.set('sessionId', opts.sessionId)
        params.set('reason', opts?.reason ?? (isBackground ? 'expired' : 'initial'))
        const res = await fetch(`/api/integrations/whatsapp/qr?${params.toString()}`, {
          method: 'GET',
          headers: buildHeaders({ Accept: 'image/png, application/json' }),
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
        })

        if (controller.signal.aborted) return

        if (res.status === 409) {
          const body = (await res.json().catch(() => ({}))) as { status?: string }
          if (body.status === 'connected') {
            transitionToConnected()
            return
          }
        }

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            code?: string
            sessionStatus?: string
            autoHealed?: boolean
          }
          if (res.status === 429 && isBackground) {
            setSecondsLeft(4)
            return
          }
          const effectiveRiskAck = opts?.riskAckAt ?? sessionRef.current?.riskAckAt ?? null
          const targetSessionId = opts?.sessionId ?? sessionRef.current?.id ?? 'default'

          // Auto-restart session once if QR stays unavailable on attempt 1
          if (
            !isBackground &&
            errJson.code === 'qr_not_ready' &&
            retryAttempt === 1 &&
            canManage &&
            effectiveRiskAck &&
            autoRestartedSessionRef.current !== targetSessionId
          ) {
            autoRestartedSessionRef.current = targetSessionId
            setLoadingLabel('Reiniciando sessão no servidor WhatsApp...')
            try {
              const endpoint = memberMode
                ? '/api/integrations/whatsapp/member'
                : '/api/integrations/whatsapp/session'
              await fetch(endpoint, {
                method: 'POST',
                headers: buildHeaders({ 'Content-Type': 'application/json' }),
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                  acceptRisk: true,
                  riskAckVersion: WHATSAPP_RISK_ACK_VERSION,
                  forceNew: false,
                  ...(displayName?.trim() ? { displayName: displayName.trim() } : {}),
                  ...(assignedTeamId && !memberMode ? { assignedTeamId } : {}),
                }),
              })
            } catch {
              // continue to scheduled retry
            }
          }

          if (!isBackground && errJson.code === 'qr_not_ready' && retryAttempt < 3) {
            setViewState('loading_qr')
            setLoadingLabel(
              errJson.autoHealed
                ? 'Sessão reiniciada. Aguardando código QR...'
                : errJson.sessionStatus === 'connecting'
                  ? 'Iniciando motor do WhatsApp, gerando QR...'
                  : `Aguardando código QR (tentativa ${retryAttempt + 2} de 4)...`
            )
            announce('Preparando sessão do WhatsApp, gerando código QR...')
            qrRetryTimerRef.current = window.setTimeout(() => {
              qrRetryTimerRef.current = null
              void fetchQr({
                background: false,
                sessionId: opts?.sessionId,
                reason: opts?.reason ?? 'initial',
                retryAttempt: retryAttempt + 1,
                riskAckAt: effectiveRiskAck,
              })
            }, 3_100)
            return
          }
          const friendly =
            errJson.code === 'qr_not_ready'
              ? {
                  kind: 'generic' as const,
                  message:
                    'O servidor WhatsApp ainda não liberou o código QR para esta sessão. Clique em "Reiniciar e gerar QR" para recriar a sessão.',
                }
              : mapApiFailureToFriendlyMessage({
                  status: res.status,
                  code: errJson.code,
                })
          if (!isBackground) {
            clearQrImage()
            setErrorState(friendly)
            setViewState('error')
            announce(friendly.message)
          }
          return
        }

        const ttlHeader = Number(res.headers.get('x-qr-expires-in'))
        let ttl =
          Number.isFinite(ttlHeader) && ttlHeader >= 5 ? Math.round(ttlHeader) : WHATSAPP_QR_DEFAULT_TTL_SECONDS

        const contentType = (res.headers.get('content-type') || '').toLowerCase()
        let nextUrl: string
        let isBlob = false

        if (contentType.includes('application/json')) {
          const json = (await res.json()) as { imageDataUrl?: string; expiresInSeconds?: number }
          if (!json.imageDataUrl || !json.imageDataUrl.startsWith('data:image/png;base64,')) {
            throw new Error('invalid_qr_payload')
          }
          nextUrl = json.imageDataUrl
          if (typeof json.expiresInSeconds === 'number' && json.expiresInSeconds >= 5) {
            ttl = Math.round(json.expiresInSeconds)
          }
        } else {
          const blob = await res.blob()
          if (blob.size < 64) {
            throw new Error('invalid_qr_blob')
          }
          nextUrl = URL.createObjectURL(blob)
          isBlob = true
        }

        // Preload before swapping so auto-refresh never flickers
        try {
          await preloadImage(nextUrl)
        } catch {
          if (isBlob) revokeBlobIfOwned(nextUrl)
          throw new Error('qr_decode_failed')
        }

        if (controller.signal.aborted) {
          if (isBlob) revokeBlobIfOwned(nextUrl)
          return
        }

        const prevBlob = activeBlobUrlRef.current
        activeBlobUrlRef.current = isBlob ? nextUrl : null
        setQrSrc(nextUrl)
        if (prevBlob && prevBlob !== nextUrl) {
          revokeBlobIfOwned(prevBlob)
        }
        setSecondsLeft(ttl)
        setViewState('qr_ready')
        if (!isBackground) {
          announce('Código QR pronto. Aponte a câmera do celular para conectar.')
        }
      } catch (err) {
        if (controller.signal.aborted) return
        if (!isBackground) {
          clearQrImage()
          const friendly = { kind: 'generic' as const, message: WHATSAPP_GENERIC_ERROR }
          setErrorState(friendly)
          setViewState('error')
          announce(friendly.message)
        } else {
          setSecondsLeft(5)
        }
        void err
      } finally {
        qrInFlightRef.current = false
        setRefreshingQr(false)
      }
    },
    [announce, assignedTeamId, buildHeaders, canManage, clearQrImage, displayName, memberMode, revokeBlobIfOwned, transitionToConnected]
  )

  const checkStatus = useCallback(
    async (opts?: { silent?: boolean; forceQrIfPending?: boolean }) => {
      try {
        const res = await fetch('/api/integrations/whatsapp/status?sync=1', {
          method: 'GET',
          headers: buildHeaders({ Accept: 'application/json' }),
          credentials: 'same-origin',
          cache: 'no-store',
        })

        if (!res.ok) {
          if (!opts?.silent) {
            const errJson = (await res.json().catch(() => ({}))) as { code?: string }
            const friendly = mapApiFailureToFriendlyMessage({
              status: res.status,
              code: errJson.code,
            })
            setErrorState(friendly)
            setViewState('error')
            announce(friendly.message)
          }
          return null
        }

        const data = (await res.json()) as { session?: SafeWhatsAppSession | null }
        const nextSession = data.session ?? null
        setSession(nextSession)

        if (opts?.silent) {
          if (nextSession?.status === 'connected') {
            const wasConnected = viewStateRef.current === 'connected'
            transitionToConnected(nextSession)
            if (!wasConnected) {
              emitBroadcast('connected')
            }
          } else if (nextSession?.status === 'scan_qr') {
            if (viewStateRef.current === 'connecting') {
              void fetchQr({
                background: false,
                sessionId: nextSession.id,
                riskAckAt: nextSession.riskAckAt ?? null,
              })
            }
          } else if (nextSession?.status === 'connecting') {
            // Never wipe an active QR code just because WAHA/DB transiently reports 'connecting' (STARTING)
            if (viewStateRef.current !== 'qr_ready' && viewStateRef.current !== 'connecting') {
              clearQrImage()
              setViewState('connecting')
              announce('Conectando...')
            }
          } else if (nextSession?.status === 'failed') {
            clearQrImage()
            setErrorState({ kind: 'generic', message: WHATSAPP_GENERIC_ERROR })
            setViewState('error')
            announce(WHATSAPP_GENERIC_ERROR)
          } else if (!nextSession || nextSession.status === 'disconnected') {
            if (viewStateRef.current !== 'risk_ack') {
              transitionToRiskAck(true)
            }
          }
          return nextSession
        }

        const derived = deriveInitialViewFromSession(nextSession)
        if (derived === 'connected') {
          transitionToConnected(nextSession)
        } else if (derived === 'connecting') {
          clearQrImage()
          setViewState('connecting')
          announce('Conectando...')
        } else if (derived === 'loading_qr' || opts?.forceQrIfPending) {
          await fetchQr({
            background: false,
            sessionId: nextSession?.id ?? null,
            riskAckAt: nextSession?.riskAckAt ?? null,
          })
        } else if (derived === 'error') {
          if (
            canManage &&
            nextSession?.riskAckAt &&
            autoRestartedSessionRef.current !== nextSession.id
          ) {
            autoRestartedSessionRef.current = nextSession.id
            setViewState('loading_qr')
            setLoadingLabel('Reiniciando sessão anterior no servidor...')
            try {
              const endpoint = memberMode
                ? '/api/integrations/whatsapp/member'
                : '/api/integrations/whatsapp/session'
              const restartRes = await fetch(endpoint, {
                method: 'POST',
                headers: buildHeaders({ 'Content-Type': 'application/json' }),
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                  acceptRisk: true,
                  riskAckVersion: WHATSAPP_RISK_ACK_VERSION,
                  forceNew: false,
                  ...(displayName?.trim() ? { displayName: displayName.trim() } : {}),
                  ...(assignedTeamId && !memberMode ? { assignedTeamId } : {}),
                }),
              })
              if (restartRes.ok) {
                const restartedData = (await restartRes.json().catch(() => ({}))) as {
                  session?: SafeWhatsAppSession
                }
                const healed = restartedData.session ?? nextSession
                setSession(healed)
                if (healed.status === 'connected') {
                  transitionToConnected(healed)
                  return healed
                }
                await new Promise((r) => window.setTimeout(r, 1_500))
                await fetchQr({
                  background: false,
                  sessionId: healed.id,
                  riskAckAt: healed.riskAckAt ?? nextSession.riskAckAt,
                })
                return healed
              }
            } catch {
              // fall through to clear error state below
            }
          }
          clearQrImage()
          setErrorState({
            kind: 'generic',
            message:
              'A sessão anterior do WhatsApp caiu no servidor. Clique em "Reiniciar e gerar QR" para abrir uma nova conexão.',
          })
          setViewState('error')
          announce('A sessão anterior do WhatsApp caiu no servidor.')
        } else {
          transitionToRiskAck(false)
        }
        return nextSession
      } catch {
        if (!opts?.silent) {
          setErrorState({ kind: 'generic', message: WHATSAPP_GENERIC_ERROR })
          setViewState('error')
          announce(WHATSAPP_GENERIC_ERROR)
        }
        return null
      }
    },
    [
      announce,
      assignedTeamId,
      buildHeaders,
      canManage,
      clearQrImage,
      displayName,
      emitBroadcast,
      fetchQr,
      memberMode,
      transitionToConnected,
      transitionToRiskAck,
    ]
  )

  const handleGenerateQr = async (bypassCheckbox = false) => {
    if (!canManage || (!riskChecked && !bypassCheckbox) || inFlightActionRef.current) return
    inFlightActionRef.current = true
    setSubmitting(true)
    setViewState('loading_qr')
    setLoadingLabel('Iniciando conexão com o servidor WhatsApp...')
    announce('Iniciando conexão com o WhatsApp.')

    try {
      const endpoint = memberMode
        ? '/api/integrations/whatsapp/member'
        : '/api/integrations/whatsapp/session'
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          acceptRisk: true,
          riskAckVersion: WHATSAPP_RISK_ACK_VERSION,
          ...(forceNew && !memberMode ? { forceNew: true } : {}),
          ...(displayName?.trim() ? { displayName: displayName.trim() } : {}),
          ...(assignedTeamId && !memberMode ? { assignedTeamId } : {}),
        }),
      })

      const data = (await res.json().catch(() => ({}))) as {
        code?: string
        session?: SafeWhatsAppSession
      }

      if (!res.ok) {
        const friendly = mapApiFailureToFriendlyMessage({
          status: res.status,
          code: data.code,
        })
        setErrorState(friendly)
        setViewState('error')
        announce(friendly.message)
        return
      }

      const nextSession = data.session ?? null
      setSession(nextSession)
      emitBroadcast('session_started')

      if (nextSession?.status === 'connected') {
        transitionToConnected(nextSession)
        return
      }

      await fetchQr({
        background: false,
        sessionId: nextSession?.id ?? null,
        riskAckAt: nextSession?.riskAckAt ?? null,
      })
    } catch {
      setErrorState({ kind: 'generic', message: WHATSAPP_GENERIC_ERROR })
      setViewState('error')
      announce(WHATSAPP_GENERIC_ERROR)
    } finally {
      inFlightActionRef.current = false
      setSubmitting(false)
    }
  }

  const handleManualNewQr = () => {
    if (qrCooldown || refreshingQr) return
    setQrCooldown(true)
    if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current)
    cooldownTimerRef.current = window.setTimeout(() => setQrCooldown(false), 3_000)
    void fetchQr({ background: Boolean(qrSrc), sessionId: session?.id ?? null, reason: 'manual' })
  }

  const handleTestConnection = async () => {
    if (testingStatus) return
    setTestingStatus(true)
    setTestFeedback(null)
    try {
      const res = await fetch('/api/integrations/whatsapp/status?sync=1', {
        method: 'GET',
        headers: buildHeaders({ Accept: 'application/json' }),
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) {
        setTestFeedback({
          ok: false,
          message: 'Não foi possível verificar a conexão agora.',
        })
        return
      }
      const data = (await res.json()) as { session?: SafeWhatsAppSession | null }
      const next = data.session ?? null
      if (next?.status === 'connected') {
        setSession(next)
        setTestFeedback({ ok: true, message: 'Conexão ativa e funcionando.' })
        announce('Conexão ativa e funcionando.')
      } else {
        setTestFeedback({
          ok: false,
          message: 'O aparelho não está conectado no momento.',
        })
        if (next) {
          setSession(next)
          setViewState(deriveInitialViewFromSession(next))
        } else {
          transitionToRiskAck(true)
        }
      }
    } catch {
      setTestFeedback({
        ok: false,
        message: 'Não foi possível verificar a conexão agora.',
      })
    } finally {
      setTestingStatus(false)
    }
  }

  const handleConfirmDisconnect = async () => {
    if (!canManage || disconnecting || inFlightActionRef.current) return
    inFlightActionRef.current = true
    setDisconnecting(true)
    try {
      const res = await fetch('/api/integrations/whatsapp/disconnect', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify(session?.id ? { sessionId: session.id } : {}),
      })

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { code?: string }
        const friendly = mapApiFailureToFriendlyMessage({
          status: res.status,
          code: errJson.code || 'disconnect_failed',
        })
        setConfirmDisconnect(false)
        setErrorState(friendly)
        setViewState('error')
        announce(friendly.message)
        return
      }

      setSession(null)
      emitBroadcast('disconnected')
      transitionToRiskAck(true)
    } catch {
      setConfirmDisconnect(false)
      const friendly = mapApiFailureToFriendlyMessage({ code: 'disconnect_failed' })
      setErrorState(friendly)
      setViewState('error')
      announce(friendly.message)
    } finally {
      inFlightActionRef.current = false
      setDisconnecting(false)
    }
  }

  const handleRetry = () => {
    setTestFeedback(null)
    if (canManage && session?.riskAckAt) {
      autoRestartedSessionRef.current = session.id
      void handleGenerateQr(true)
      return
    }
    void checkStatus({ silent: false })
  }

  const checkStatusRef = useRef(checkStatus)
  checkStatusRef.current = checkStatus

  // Open/close lifecycle & focus restore (runs strictly on open/close)
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort()
      clearQrImage()
      setConfirmDisconnect(false)
      setTestFeedback(null)
      setRiskChecked(false)
      if (cooldownTimerRef.current) {
        window.clearTimeout(cooldownTimerRef.current)
        cooldownTimerRef.current = null
      }
      if (qrRetryTimerRef.current) {
        window.clearTimeout(qrRetryTimerRef.current)
        qrRetryTimerRef.current = null
      }
      setQrCooldown(false)
      if (previousFocusRef.current) {
        previousFocusRef.current.focus()
        previousFocusRef.current = null
      }
      return
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null
    autoRestartedSessionRef.current = null
    setLoadingLabel('Verificando sessão do WhatsApp...')
    setViewState('checking')
    setConfirmDisconnect(false)
    setTestFeedback(null)
    setRiskChecked(false)
    void checkStatusRef.current({ silent: false })

    const focusTimer = window.setTimeout(() => {
      dialogRef.current?.focus()
    }, 0)

    return () => {
      window.clearTimeout(focusTimer)
      if (qrRetryTimerRef.current) {
        window.clearTimeout(qrRetryTimerRef.current)
        qrRetryTimerRef.current = null
      }
      abortRef.current?.abort()
    }
  }, [open, clearQrImage])

  // Keyboard trap + Escape handler
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (confirmDisconnect) {
          setConfirmDisconnect(false)
          return
        }
        onClose()
        return
      }
      if (e.key !== 'Tab' || !dialogRef.current) return
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null)
      if (focusables.length === 0) {
        e.preventDefault()
        dialogRef.current.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === dialogRef.current) {
          e.preventDefault()
          last.focus()
        }
      } else if (document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, confirmDisconnect, onClose])

  // Countdown + flicker-free automatic QR refresh
  useEffect(() => {
    if (!open || viewState !== 'qr_ready') return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void fetchQr({ background: true, sessionId: session?.id ?? null, reason: 'expired' })
          return WHATSAPP_QR_DEFAULT_TTL_SECONDS
        }
        return prev - 1
      })
    }, 1_000)
    return () => window.clearInterval(timer)
  }, [open, viewState, fetchQr, session?.id])

  // Lightweight status poll fallback while waiting for scan or connecting
  useEffect(() => {
    if (!open || (viewState !== 'qr_ready' && viewState !== 'connecting')) return
    const interval = window.setInterval(() => {
      void checkStatus({ silent: true })
    }, STATUS_POLL_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [open, viewState, checkStatus])

  // Cross-tab BroadcastChannel sync
  useEffect(() => {
    if (!open || typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME)
    broadcastRef.current = channel
    channel.onmessage = (event) => {
      const payload = event.data as { event?: string; workspaceId?: string | null } | null
      if (!payload || payload.workspaceId !== workspaceId) return
      void checkStatus({ silent: true })
    }
    return () => {
      channel.close()
      broadcastRef.current = null
    }
  }, [open, workspaceId, checkStatus])

  // Supabase Realtime subscription scoped strictly to workspace_id (or tenant_id fallback)
  useEffect(() => {
    if (!open || (!workspaceId && !tenantId)) return
    const filterCol = workspaceId ? 'workspace_id' : 'tenant_id'
    const filterVal = workspaceId || tenantId
    const channel = supabase
      .channel(`wa-qr-${filterVal}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'whatsapp_sessions',
          filter: `${filterCol}=eq.${filterVal}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | null
          if (!row) return
          const nextStatus = mapRealtimeStatusToServerStatus(
            row.connection_status ?? row.status
          )
          if (!nextStatus) return

          const phoneLast4 =
            typeof row.phone_last4 === 'string' ? row.phone_last4 : null
          const nextConnectedAt =
            typeof row.connected_at === 'string' ? row.connected_at : null

          if (nextStatus === 'connected') {
            const currentSession = sessionRef.current
            transitionToConnected({
              id: typeof row.id === 'string' ? row.id : currentSession?.id ?? '',
              status: 'connected',
              phoneLast4,
              phoneMasked: formatMaskedPhoneClient(phoneLast4),
              connectedAt: nextConnectedAt ?? new Date().toISOString(),
              lastSeenAt: new Date().toISOString(),
              riskAckVersion:
                typeof row.risk_ack_version === 'string'
                  ? row.risk_ack_version
                  : currentSession?.riskAckVersion ?? null,
              riskAckAt:
                typeof row.risk_ack_at === 'string'
                  ? row.risk_ack_at
                  : currentSession?.riskAckAt ?? null,
              createdAt:
                typeof row.created_at === 'string'
                  ? row.created_at
                  : currentSession?.createdAt ?? new Date().toISOString(),
            })
          } else if (nextStatus === 'scan_qr') {
            if (viewStateRef.current === 'connecting') {
              const currentSession = sessionRef.current
              void fetchQr({
                background: false,
                sessionId: typeof row.id === 'string' ? row.id : currentSession?.id ?? null,
                riskAckAt:
                  typeof row.risk_ack_at === 'string'
                    ? row.risk_ack_at
                    : currentSession?.riskAckAt ?? null,
              })
            }
          } else if (nextStatus === 'connecting') {
            // Keep a displayed QR visible while WAHA is awaiting scan
            if (viewStateRef.current !== 'qr_ready' && viewStateRef.current !== 'connecting') {
              clearQrImage()
              setViewState('connecting')
              announce('Conectando...')
            }
          } else if (nextStatus === 'failed') {
            clearQrImage()
            setErrorState({ kind: 'generic', message: WHATSAPP_GENERIC_ERROR })
            setViewState('error')
            announce(WHATSAPP_GENERIC_ERROR)
          } else if (nextStatus === 'disconnected') {
            transitionToRiskAck(true)
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [
    open,
    workspaceId,
    tenantId,
    announce,
    clearQrImage,
    fetchQr,
    transitionToConnected,
    transitionToRiskAck,
  ])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="whatsapp-qr-modal-title"
        aria-describedby="whatsapp-qr-modal-desc"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5 max-h-[92vh] overflow-y-auto focus:outline-none"
      >
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: '#25D366', color: '#0D0D12' }}
            >
              <MessageCircle className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="min-w-0">
              <h2
                id="whatsapp-qr-modal-title"
                className="text-[18px] leading-[24px] font-semibold text-[var(--crm-text)]"
              >
                WhatsApp
              </h2>
              <p
                id="whatsapp-qr-modal-desc"
                className="text-[13px] leading-[18px] text-[var(--crm-text-muted)]"
              >
                Conecte seu número ao Flowik CRM por código QR
              </p>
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

        {/* Checking state skeleton */}
        {viewState === 'checking' && (
          <div className="space-y-4 py-2" aria-busy="true" aria-label="Carregando status do WhatsApp">
            <SkeletonBlock className="h-[20px] w-3/4" />
            <SkeletonBlock className="h-[88px] w-full rounded-xl" />
            <SkeletonBlock className="h-10 w-full rounded-lg" />
          </div>
        )}

        {/* State 1: Risk Acknowledgment */}
        {viewState === 'risk_ack' && (
          <div className="space-y-5">
            {!canManage && (
              <div className="rounded-lg border border-[rgba(255,189,76,0.3)] bg-[var(--crm-warning-soft)] px-3.5 py-2.5 text-[13px] text-[var(--crm-warning-text)]">
                Somente Owner e Admin podem conectar ou desconectar o WhatsApp.
              </div>
            )}

            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
              <div className="flex items-center gap-2 text-[var(--crm-text)]">
                <ShieldAlert className="w-4 h-4 text-[var(--crm-warning-text)] shrink-0" />
                <span className="text-[14px] font-semibold">Ciência do risco</span>
              </div>

              <label
                htmlFor="whatsapp-risk-ack"
                className="flex items-start gap-3 cursor-pointer select-none"
              >
                <input
                  id="whatsapp-risk-ack"
                  type="checkbox"
                  checked={riskChecked}
                  disabled={!canManage || submitting}
                  onChange={(e) => setRiskChecked(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border border-[var(--crm-border-strong)] accent-[#0D0D12] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <span className="text-[13px] leading-[20px] text-[var(--crm-text-muted)]">
                  {WHATSAPP_RISK_ACK_TEXT}
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <FintechButton type="button" variant="secondary" onClick={onClose}>
                Cancelar
              </FintechButton>
              <FintechButton
                type="button"
                variant="contrast"
                loading={submitting}
                disabled={!riskChecked || !canManage || submitting}
                onClick={() => void handleGenerateQr()}
              >
                Gerar QR code
              </FintechButton>
            </div>
          </div>
        )}

        {/* State 2: Loading QR Skeleton (exact 288x288 geometry = 256px QR + 16px border padding) */}
        {viewState === 'loading_qr' && (
          <div className="space-y-4 py-2 text-center" aria-busy="true" aria-label="Carregando código QR">
            <SkeletonBlock className="w-[288px] h-[288px] rounded-2xl mx-auto" />
            <div className="inline-flex items-center justify-center gap-2 text-[13px] font-medium text-[var(--crm-text-muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{loadingLabel}</span>
            </div>
            <div className="space-y-2 max-w-[360px] mx-auto">
              <SkeletonBlock className="h-[14px] w-full" />
              <SkeletonBlock className="h-[14px] w-5/6 mx-auto" />
            </div>
          </div>
        )}

        {/* State 3: QR Code Ready */}
        {viewState === 'qr_ready' && qrSrc && (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-3">
              <div className="p-4 rounded-2xl bg-white border border-[var(--crm-border)] inline-flex items-center justify-center">
                <img
                  src={qrSrc}
                  alt="Código QR para conectar seu WhatsApp ao Flowik"
                  width={256}
                  height={256}
                  draggable={false}
                  className="w-[256px] h-[256px] min-w-[256px] min-h-[256px] block select-none"
                />
              </div>

              <p className="text-[13px] font-medium text-[var(--crm-text-muted)] tabular-nums">
                Atualizando em {secondsLeft} s
              </p>
            </div>

            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-2.5">
              <p className="text-[13px] leading-[18px] font-medium text-[var(--crm-text)]">
                {WHATSAPP_INSTRUCTION_SUMMARY}
              </p>
              <ol className="list-decimal list-inside space-y-1 text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                {WHATSAPP_INSTRUCTIONS.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <FintechButton type="button" variant="ghost" onClick={onClose}>
                Fechar
              </FintechButton>
              <FintechButton
                type="button"
                variant="secondary"
                loading={refreshingQr}
                disabled={qrCooldown || refreshingQr}
                onClick={handleManualNewQr}
              >
                <RefreshCw className="w-4 h-4" />
                <span>Gerar novo código</span>
              </FintechButton>
            </div>
          </div>
        )}

        {/* State 4: Connecting */}
        {viewState === 'connecting' && (
          <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center">
              <Loader2 className="w-5 h-5 text-[var(--crm-text)] motion-safe:animate-spin" />
            </div>
            <h3 className="text-[17px] font-semibold text-[var(--crm-text)]">
              Conectando...
            </h3>
            <p className="text-[13px] text-[var(--crm-text-muted)] max-w-[300px]">
              Finalizando a vinculação do aparelho com o Flowik.
            </p>
            <div className="pt-2">
              <FintechButton
                type="button"
                variant="secondary"
                size="sm"
                loading={refreshingQr}
                disabled={qrCooldown || refreshingQr}
                onClick={handleManualNewQr}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ver QR Code</span>
              </FintechButton>
            </div>
          </div>
        )}

        {/* State 5: Connected */}
        {viewState === 'connected' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-5 flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[17px] font-semibold text-[var(--crm-text)]">
                  WhatsApp conectado
                </h3>
                <p className="text-[15px] font-semibold text-[var(--crm-text)] tabular-nums">
                  {session?.phoneMasked ?? 'Número vinculado'}
                </p>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Conectado em {formatConnectedDatePtBr(session?.connectedAt)}
                </p>
              </div>
            </div>

            {testFeedback && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${
                  testFeedback.ok
                    ? 'border-[rgba(40,127,110,0.35)] bg-[var(--crm-success-soft)] text-[var(--crm-success-text)]'
                    : 'border-[rgba(223,28,65,0.3)] bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)]'
                }`}
              >
                {testFeedback.message}
              </div>
            )}

            {confirmDisconnect ? (
              <div className="rounded-xl border border-[rgba(223,28,65,0.3)] bg-[var(--crm-danger-soft)] p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Desconectar WhatsApp?
                  </p>
                  <p className="text-[13px] text-[var(--crm-text-muted)]">
                    O aparelho será desvinculado imediatamente e o atendimento automático será pausado.
                  </p>
                </div>
                <div className="flex justify-end gap-2">
                  <FintechButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={disconnecting}
                    onClick={() => setConfirmDisconnect(false)}
                  >
                    Cancelar
                  </FintechButton>
                  <FintechButton
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={disconnecting}
                    onClick={() => void handleConfirmDisconnect()}
                  >
                    Confirmar desconexão
                  </FintechButton>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {canManage ? (
                  <FintechButton
                    type="button"
                    variant="dangerOutline"
                    onClick={() => setConfirmDisconnect(true)}
                  >
                    Desconectar
                  </FintechButton>
                ) : (
                  <span />
                )}
                <FintechButton
                  type="button"
                  variant="secondary"
                  loading={testingStatus}
                  onClick={() => void handleTestConnection()}
                >
                  Testar conexão
                </FintechButton>
              </div>
            )}
          </div>
        )}

        {/* State 6: Error / Expired / No Capacity / Unavailable */}
        {viewState === 'error' && (
          <div className="py-6 flex flex-col items-center justify-center text-center gap-4">
            <div className="w-12 h-12 rounded-full bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-[340px]">
              <h3 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Não foi possível concluir a conexão
              </h3>
              <p className="text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                {errorState.message}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <FintechButton type="button" variant="secondary" onClick={onClose}>
                Fechar
              </FintechButton>
              <FintechButton type="button" variant="contrast" onClick={handleRetry}>
                {canManage && session?.riskAckAt ? 'Reiniciar e gerar QR' : 'Tentar novamente'}
              </FintechButton>
            </div>
          </div>
        )}

        {/* Subtle footer row: Official Meta API (disabled Coming Soon for users; flag-gated for staff) */}
        <div className="pt-4 border-t border-[var(--crm-border)] flex items-center justify-between gap-3">
          <span className="text-[13px] text-[var(--crm-text-muted)]">
            API oficial da Meta
          </span>
          {showStaffMetaLink ? (
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenStaffMetaApi?.()
              }}
              className="text-[12px] font-medium text-[var(--crm-text)] underline underline-offset-2 hover:opacity-80 cursor-pointer"
            >
              Configurar (staff)
            </button>
          ) : (
            <StatusBadge tone="neutral">Em breve</StatusBadge>
          )}
        </div>
      </div>
    </div>
  )
}
