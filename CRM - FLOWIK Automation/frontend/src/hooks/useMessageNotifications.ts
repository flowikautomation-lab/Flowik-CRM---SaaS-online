import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database'
import {
  isNotificationSoundMuted,
  playNotificationSound,
  setNotificationSoundMuted,
  unlockNotificationAudio,
} from '@/lib/notificationSound'
import {
  NOTIF_PREFS_EVENT,
  readLocalNotificationPrefs,
  type NotificationPrefs,
} from '@/lib/notificationPrefs'

type MessageRow = Tables<'messages'>
type ActivityRow = Tables<'activities'>

export type BrowserNotifPermission = 'default' | 'granted' | 'denied' | 'unsupported'

export interface MessageNotificationItem {
  id: string
  kind: 'message' | 'activity' | 'email'
  contactId: string | null
  activityId?: string
  transbordoTipo?: 'ajuda' | 'nao_soube_responder' | null
  senderName: string
  preview: string
  createdAt: string
  read: boolean
}

function getInitialBrowserPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  return Notification.permission as BrowserNotifPermission
}

function formatMessagePreview(msg: Pick<MessageRow, 'tipo' | 'conteudo'>): string {
  if (msg.tipo === 'imagem') return msg.conteudo && msg.conteudo !== '[imagem]' ? msg.conteudo.slice(0, 90) : 'Imagem recebida'
  if (msg.tipo === 'audio') return 'Áudio recebido'
  if (msg.tipo === 'pdf') return 'Documento recebido'
  const clean = (msg.conteudo || '').trim()
  if (!clean) return 'Nova mensagem recebida'
  return clean.length > 90 ? `${clean.slice(0, 90)}...` : clean
}

function resolveActivityHandoffTipo(
  row: Pick<ActivityRow, 'transbordo_tipo' | 'activity_type'>
): 'ajuda' | 'nao_soube_responder' | null {
  if (row.transbordo_tipo === 'nao_soube_responder' || row.activity_type === 'transbordo_duvida') {
    return 'nao_soube_responder'
  }
  if (row.transbordo_tipo === 'ajuda' || row.activity_type === 'transbordo_ajuda') {
    return 'ajuda'
  }
  return null
}

function formatActivityPreview(row: ActivityRow): string {
  const clean = (row.pergunta_lead || row.motivo_ia || row.description || row.title || '').trim()
  if (!clean) return 'Novo card aguardando revisão humana em Activities.'
  return clean.length > 100 ? `${clean.slice(0, 100)}...` : clean
}

export function useMessageNotifications({
  tenantId,
  onOpenContact,
  onOpenActivities,
  enableRealtime = true,
}: {
  tenantId: string | null | undefined
  onOpenContact: (contactId: string) => void
  onOpenActivities?: () => void
  enableRealtime?: boolean
}) {
  const [items, setItems] = useState<MessageNotificationItem[]>([])
  const [pendingActivitiesCount, setPendingActivitiesCount] = useState<number>(0)
  const [browserPermission, setBrowserPermission] = useState<BrowserNotifPermission>(
    getInitialBrowserPermission
  )
  const [soundMuted, setSoundMuted] = useState<boolean>(isNotificationSoundMuted)
  const prefsRef = useRef<NotificationPrefs>(readLocalNotificationPrefs())
  const seenIdsRef = useRef<Set<string>>(new Set())
  const contactNameCacheRef = useRef<Map<string, string>>(new Map())
  const instanceIdRef = useRef<string>(Math.random().toString(36).slice(2, 10))
  const onOpenContactRef = useRef(onOpenContact)
  const onOpenActivitiesRef = useRef(onOpenActivities)

  useEffect(() => {
    onOpenContactRef.current = onOpenContact
  }, [onOpenContact])

  useEffect(() => {
    onOpenActivitiesRef.current = onOpenActivities
  }, [onOpenActivities])

  useEffect(() => {
    unlockNotificationAudio()
    const handlePrefsChange = (e: Event) => {
      const next = (e as CustomEvent<NotificationPrefs>).detail
      if (next) {
        prefsRef.current = next
        setSoundMuted(!next.soundEnabled || next.soundVolume <= 0)
      }
    }
    window.addEventListener(NOTIF_PREFS_EVENT, handlePrefsChange)
    return () => window.removeEventListener(NOTIF_PREFS_EVENT, handlePrefsChange)
  }, [])

  const resolveSenderName = useCallback(
    async (contactId: string): Promise<string> => {
      const cached = contactNameCacheRef.current.get(contactId)
      if (cached) return cached
      if (!tenantId) return 'Novo contato'
      try {
        const { data } = await supabase
          .from('contacts')
          .select('nome, telefone')
          .eq('id', contactId)
          .eq('tenant_id', tenantId)
          .maybeSingle()
        const resolved = (data?.nome || data?.telefone || 'Novo contato').trim()
        contactNameCacheRef.current.set(contactId, resolved)
        return resolved
      } catch {
        return 'Novo contato'
      }
    },
    [tenantId]
  )

  const refreshPendingActivitiesCount = useCallback(async () => {
    if (!tenantId) {
      setPendingActivitiesCount(0)
      return
    }
    try {
      const { count } = await supabase
        .from('activities')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('completed', false)
      const nextCount = count ?? 0
      setPendingActivitiesCount(nextCount)
      if (nextCount === 0) {
        setItems((prev) =>
          prev.some((it) => it.kind === 'activity' && !it.read)
            ? prev.map((it) => (it.kind === 'activity' ? { ...it, read: true } : it))
            : prev
        )
      }
    } catch {
      // ignore non-critical badge refresh errors
    }
  }, [tenantId])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleActivitiesChanged = (event: Event) => {
      const custom = event as CustomEvent<{ resolvedId?: string } | undefined>
      const resolvedId = custom.detail?.resolvedId
      if (resolvedId) {
        setItems((prev) =>
          prev.map((it) =>
            it.kind === 'activity' && it.activityId === resolvedId ? { ...it, read: true } : it
          )
        )
      }
      void refreshPendingActivitiesCount()
    }
    window.addEventListener('flowik:activities-changed', handleActivitiesChanged)
    return () => {
      window.removeEventListener('flowik:activities-changed', handleActivitiesChanged)
    }
  }, [refreshPendingActivitiesCount])

  // Single multiplexed Realtime channel for messages, inbound emails and activities
  // (3x fewer WebSocket subscriptions per user tab compared to separate channels).
  useEffect(() => {
    if (!tenantId) {
      setPendingActivitiesCount(0)
      return
    }

    void refreshPendingActivitiesCount()

    if (!enableRealtime) return

    const channel = supabase
      .channel(`global-notifs-${tenantId}-${instanceIdRef.current}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          const msg = payload.new as MessageRow
          if (!msg || msg.direcao !== 'in') return
          if (seenIdsRef.current.has(msg.id)) return
          seenIdsRef.current.add(msg.id)

          void (async () => {
            const prefs = prefsRef.current
            if (!prefs.general || !prefs.conversationAlerts) return

            const senderName = await resolveSenderName(msg.contact_id)
            const preview = formatMessagePreview(msg)
            const createdAt = msg.criado_em || new Date().toISOString()

            setItems((prev) => [
              {
                id: msg.id,
                kind: 'message',
                contactId: msg.contact_id,
                senderName,
                preview,
                createdAt,
                read: false,
              },
              ...prev.slice(0, 29),
            ])

            if (prefs.soundEnabled && prefs.soundVolume > 0 && !isNotificationSoundMuted()) {
              playNotificationSound(false, prefs.soundVolume)
            }

            toast(senderName, {
              description: preview,
              duration: 6000,
              action: {
                label: 'Abrir',
                onClick: () => onOpenContactRef.current(msg.contact_id),
              },
            })

            if (
              prefs.methods.push &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted' &&
              (document.hidden || !document.hasFocus())
            ) {
              try {
                const n = new Notification(`Nova mensagem · ${senderName}`, {
                  body: preview,
                  icon: '/icon.png',
                  badge: '/icon.png',
                  tag: `flowik-msg-${msg.contact_id}`,
                })
                n.onclick = () => {
                  window.focus()
                  onOpenContactRef.current(msg.contact_id)
                  n.close()
                }
              } catch {
                // ignore
              }
            }
          })()
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'email_messages',
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string
            direction?: string
            from_email?: string
            subject?: string
            created_at?: string
          } | undefined
          if (!row?.id || row.direction !== 'inbound') return
          const dedupeKey = `email:${row.id}`
          if (seenIdsRef.current.has(dedupeKey)) return
          const emailSeenStorageKey = 'flowik:notif-seen-emails'
          let seenEmails: string[] = []
          try {
            const parsed = JSON.parse(window.localStorage.getItem(emailSeenStorageKey) || '[]')
            if (Array.isArray(parsed)) seenEmails = parsed.map(String)
          } catch {
            seenEmails = []
          }
          if (seenEmails.includes(dedupeKey)) return
          const nextSeen = [...seenEmails, dedupeKey].slice(-200)
          try {
            window.localStorage.setItem(emailSeenStorageKey, JSON.stringify(nextSeen))
          } catch {
            // ignore storage errors
          }
          seenIdsRef.current.add(dedupeKey)

          // Ignore old inbound emails replayed on mount/reconnect (> 2 minutes old)
          const createdMs = row.created_at ? Date.parse(row.created_at) : NaN
          if (!Number.isNaN(createdMs) && Date.now() - createdMs > 120_000) {
            return
          }

          const prefs = prefsRef.current
          if (!prefs.general) return

          const senderName = row.from_email || 'Novo e-mail'
          const preview = (row.subject || 'Novo e-mail recebido').trim()
          const createdAt = row.created_at || new Date().toISOString()

          setItems((prev) => [
            {
              id: dedupeKey,
              kind: 'email',
              contactId: null,
              senderName,
              preview,
              createdAt,
              read: false,
            },
            ...prev.slice(0, 29),
          ])

          if (prefs.soundEnabled && prefs.soundVolume > 0 && !isNotificationSoundMuted()) {
            playNotificationSound(false, prefs.soundVolume)
          }

          toast.info(`Novo e-mail de ${senderName}`, {
            description: preview,
            duration: 7000,
          })

          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(`Novo e-mail: ${senderName}`, { body: preview })
            } catch {
              // ignore
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'activities',
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          void refreshPendingActivitiesCount()
          if (payload.eventType !== 'INSERT') return
          const row = payload.new as ActivityRow
          if (!row || row.completed === true) return
          const dedupeKey = `activity:${row.id}`
          if (seenIdsRef.current.has(dedupeKey)) return
          seenIdsRef.current.add(dedupeKey)

          void (async () => {
            const prefs = prefsRef.current
            if (!prefs.general) return

            const handoffTipo = resolveActivityHandoffTipo(row)
            const contactName = row.contact_id ? await resolveSenderName(row.contact_id) : null
            const baseLabel =
              handoffTipo === 'nao_soube_responder'
                ? 'IA não soube responder'
                : handoffTipo === 'ajuda'
                  ? 'IA precisa de ajuda'
                  : 'Novo card em Activities'
            const title = contactName ? `${baseLabel} · ${contactName}` : baseLabel
            const preview = formatActivityPreview(row)
            const createdAt = row.created_at || new Date().toISOString()

            setItems((prev) => [
              {
                id: dedupeKey,
                kind: 'activity',
                contactId: row.contact_id ?? null,
                activityId: row.id,
                transbordoTipo: handoffTipo,
                senderName: title,
                preview,
                createdAt,
                read: false,
              },
              ...prev.slice(0, 29),
            ])

            if (prefs.soundEnabled && prefs.soundVolume > 0 && !isNotificationSoundMuted()) {
              playNotificationSound(false, prefs.soundVolume)
            }

            const openFn = () => {
              if (onOpenActivitiesRef.current) {
                onOpenActivitiesRef.current()
              } else if (row.contact_id) {
                onOpenContactRef.current(row.contact_id)
              }
            }

            if (handoffTipo === 'ajuda') {
              toast.warning(title, {
                description: preview,
                duration: 8000,
                action: { label: 'Revisar', onClick: openFn },
              })
            } else {
              toast.info(title, {
                description: preview,
                duration: 8000,
                action: { label: 'Revisar', onClick: openFn },
              })
            }

            if (
              prefs.methods.push &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              try {
                const n = new Notification(title, {
                  body: preview,
                  icon: '/icon.png',
                  badge: '/icon.png',
                  tag: `flowik-activity-${row.id}`,
                })
                n.onclick = () => {
                  window.focus()
                  openFn()
                  n.close()
                }
              } catch {
                // ignore notification constructor errors in restricted environments
              }
            }
          })()
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [enableRealtime, refreshPendingActivitiesCount, resolveSenderName, tenantId])

  const requestBrowserPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermission('unsupported')
      toast.info('Seu navegador não suporta notificações externas.')
      return 'unsupported' as BrowserNotifPermission
    }
    try {
      const result = await Notification.requestPermission()
      const typed = result as BrowserNotifPermission
      setBrowserPermission(typed)
      if (typed === 'granted') {
        playNotificationSound(true)
        toast.success('Notificações ativadas! Você será avisado mesmo em outras abas.')
      } else if (typed === 'denied') {
        toast.error('Permissão negada. Você pode liberar nas configurações do navegador.')
      }
      return typed
    } catch {
      return browserPermission
    }
  }, [browserPermission])

  const toggleSoundMuted = useCallback(() => {
    setSoundMuted((prev) => {
      const next = !prev
      setNotificationSoundMuted(next)
      if (!next) {
        playNotificationSound(true)
      }
      return next
    })
  }, [])

  const testSound = useCallback(() => {
    playNotificationSound(true)
  }, [])

  const markRead = useCallback((id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, read: true } : it)))
  }, [])

  const markAllRead = useCallback(() => {
    setItems((prev) => prev.map((it) => (it.read ? it : { ...it, read: true })))
  }, [])

  const unreadCount = items.filter((it) => !it.read).length

  return {
    items,
    unreadCount,
    pendingActivitiesCount,
    browserPermission,
    requestBrowserPermission,
    soundMuted,
    toggleSoundMuted,
    testSound,
    markRead,
    markAllRead,
  }
}
