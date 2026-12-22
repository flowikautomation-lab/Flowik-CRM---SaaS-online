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

type MessageRow = Tables<'messages'>

export type BrowserNotifPermission = 'default' | 'granted' | 'denied' | 'unsupported'

export interface MessageNotificationItem {
  id: string
  contactId: string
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

export function useMessageNotifications({
  tenantId,
  onOpenContact,
}: {
  tenantId: string | null | undefined
  onOpenContact: (contactId: string) => void
}) {
  const [items, setItems] = useState<MessageNotificationItem[]>([])
  const [browserPermission, setBrowserPermission] = useState<BrowserNotifPermission>(
    getInitialBrowserPermission
  )
  const [soundMuted, setSoundMuted] = useState<boolean>(isNotificationSoundMuted)
  const seenIdsRef = useRef<Set<string>>(new Set())
  const contactNameCacheRef = useRef<Map<string, string>>(new Map())
  const onOpenContactRef = useRef(onOpenContact)

  useEffect(() => {
    onOpenContactRef.current = onOpenContact
  }, [onOpenContact])

  useEffect(() => {
    unlockNotificationAudio()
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

  useEffect(() => {
    if (!tenantId) return

    const channel = supabase
      .channel(`global-msg-notif-${tenantId}`)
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
            const senderName = await resolveSenderName(msg.contact_id)
            const preview = formatMessagePreview(msg)
            const createdAt = msg.criado_em || new Date().toISOString()

            setItems((prev) => [
              {
                id: msg.id,
                contactId: msg.contact_id,
                senderName,
                preview,
                createdAt,
                read: false,
              },
              ...prev.slice(0, 24),
            ])

            // Audible chime
            playNotificationSound(false)

            // In-app toast in top-right corner
            toast(senderName, {
              description: preview,
              duration: 6000,
              action: {
                label: 'Abrir',
                onClick: () => onOpenContactRef.current(msg.contact_id),
              },
            })

            // Native desktop / background tab notification when permission granted
            if (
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
  }, [resolveSenderName, tenantId])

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
    browserPermission,
    requestBrowserPermission,
    soundMuted,
    toggleSoundMuted,
    testSound,
    markRead,
    markAllRead,
  }
}
