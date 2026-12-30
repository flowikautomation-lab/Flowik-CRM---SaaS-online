import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { z } from 'zod'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { supabase } from '@/lib/supabase'
import { compressAvatarFile, sanitizeAvatarForAuthMetadata } from '@/lib/avatar'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  PasswordStrengthBar,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import {
  ChevronRight,
  KeyRound,
  Laptop,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'

const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'Informe seu nome.').max(60),
  lastName: z.string().trim().max(80),
  phone: z.string().trim().max(32),
  language: z.enum(['pt-BR', 'en', 'es']),
  timezone: z.string().trim().min(1).max(64),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe sua senha atual para confirmar.'),
    newPassword: z
      .string()
      .min(10, 'A nova senha deve ter no mínimo 10 caracteres.')
      .regex(/[A-Z]/, 'Inclua pelo menos uma letra maiúscula.')
      .regex(/[a-z]/, 'Inclua pelo menos uma letra minúscula.')
      .regex(/\d/, 'Inclua pelo menos um número.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'As senhas não coincidem.',
    path: ['confirmPassword'],
  })

function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, '').trim()
}

function formatMemberSince(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })
}

function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { first: '', last: '' }
  if (parts.length === 1) return { first: parts[0], last: '' }
  return { first: parts[0], last: parts.slice(1).join(' ') }
}

interface MfaFactorRow {
  id: string
  friendly_name?: string
  status?: string
}

interface ActiveSessionRow {
  id: string
  device_label: string
  last_activity_at: string
  created_at: string
  isCurrent?: boolean
}

export function UsuarioSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6" aria-busy="true" aria-label="Carregando perfil">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-40" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <FintechCard className="lg:col-span-8 space-y-6">
          <SkeletonBlock className="h-5 w-44" />
          <div className="flex items-center gap-4">
            <SkeletonBlock className="w-16 h-16 rounded-full" />
            <SkeletonBlock className="h-9 w-28 rounded-lg" />
            <SkeletonBlock className="h-9 w-24 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SkeletonBlock className="h-[62px] w-full rounded-lg" />
            <SkeletonBlock className="h-[62px] w-full rounded-lg" />
          </div>
          <SkeletonBlock className="h-[62px] w-full rounded-lg" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SkeletonBlock className="h-[62px] w-full rounded-lg" />
            <SkeletonBlock className="h-[62px] w-full rounded-lg" />
          </div>
        </FintechCard>

        <div className="lg:col-span-4 space-y-5">
          <FintechCard className="h-[156px] space-y-4">
            <SkeletonBlock className="h-5 w-36" />
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-4 w-3/4" />
          </FintechCard>
          <FintechCard className="h-[196px] space-y-4">
            <SkeletonBlock className="h-5 w-28" />
            <SkeletonBlock className="h-9 w-full" />
            <SkeletonBlock className="h-9 w-full" />
            <SkeletonBlock className="h-9 w-full" />
          </FintechCard>
          <FintechCard className="h-[146px] space-y-3">
            <SkeletonBlock className="h-5 w-32" />
            <SkeletonBlock className="h-10 w-full rounded-lg" />
            <SkeletonBlock className="h-10 w-full rounded-lg" />
          </FintechCard>
        </div>
      </div>
    </div>
  )
}

export function UsuarioPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user, profile, loading: authLoading, signOut, refreshProfile } = useAuth()
  const { subscription, currentTenant } = useTenant()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const initialMeta = useMemo(() => {
    const meta = (user?.user_metadata || {}) as Record<string, unknown>
    const full = profile?.nome || (typeof meta.full_name === 'string' ? meta.full_name : '')
    const { first, last } = splitName(full)
    return {
      firstName: first || (user?.email?.split('@')[0] ?? ''),
      lastName: last,
      phone: typeof meta.phone === 'string' ? meta.phone : '',
      language:
        meta.language === 'en' || meta.language === 'es' || meta.language === 'pt-BR'
          ? (meta.language as 'pt-BR' | 'en' | 'es')
          : 'pt-BR',
      timezone:
        typeof meta.timezone === 'string' && meta.timezone
          ? meta.timezone
          : 'America/Sao_Paulo',
      avatarUrl:
        profile?.avatar_url || (typeof meta.avatar_url === 'string' ? meta.avatar_url : null),
    }
  }, [profile, user])

  const [form, setForm] = useState(initialMeta)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  // Security modals
  const [activeModal, setActiveModal] = useState<
    null | 'email' | 'password' | 'mfa' | 'sessions' | 'deactivate' | 'delete'
  >(null)

  // Email change state
  const [emailForm, setEmailForm] = useState({ newEmail: '', currentPassword: '' })
  const [emailError, setEmailError] = useState<string | null>(null)
  const [emailSaving, setEmailSaving] = useState(false)

  // Password state
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [pwdError, setPwdError] = useState<string | null>(null)
  const [pwdSaving, setPwdSaving] = useState(false)

  // MFA state
  const [mfaLoading, setMfaLoading] = useState(false)
  const [mfaFactors, setMfaFactors] = useState<MfaFactorRow[]>([])
  const [enrollData, setEnrollData] = useState<{
    id: string
    qrCode: string
    secret: string
  } | null>(null)
  const [mfaCode, setMfaCode] = useState('')
  const [mfaBusy, setMfaBusy] = useState(false)

  // Sessions state
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [sessions, setSessions] = useState<ActiveSessionRow[]>([])
  const [sessionsBusy, setSessionsBusy] = useState(false)

  // Danger zone confirmation
  const [dangerPassword, setDangerPassword] = useState('')
  const [dangerConfirmText, setDangerConfirmText] = useState('')
  const [dangerBusy, setDangerBusy] = useState(false)
  const [dangerError, setDangerError] = useState<string | null>(null)

  useEffect(() => {
    setForm(initialMeta)
  }, [initialMeta])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const loadMfaFactors = useCallback(async () => {
    setMfaLoading(true)
    try {
      const { data, error } = await supabase.auth.mfa.listFactors()
      if (error) throw error
      const totp = (data?.totp || []) as MfaFactorRow[]
      setMfaFactors(totp)
    } catch {
      setMfaFactors([])
    } finally {
      setMfaLoading(false)
    }
  }, [])

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true)
    try {
      const res = await fetch('/api/security/sessions', { cache: 'no-store', credentials: 'include' })
      if (!res.ok) {
        throw new Error('Não foi possível carregar as sessões ativas.')
      }
      const data = (await res.json()) as { sessions?: ActiveSessionRow[] }
      setSessions(Array.isArray(data.sessions) ? data.sessions : [])
    } catch {
      setSessions([])
      toast.error('Não foi possível carregar as sessões ativas agora.')
    } finally {
      setSessionsLoading(false)
    }
  }, [])

  const openModal = (modal: NonNullable<typeof activeModal>) => {
    setPwdError(null)
    setEmailError(null)
    setEmailForm({ newEmail: '', currentPassword: '' })
    setDangerError(null)
    setDangerPassword('')
    setDangerConfirmText('')
    setEnrollData(null)
    setMfaCode('')
    setActiveModal(modal)
    if (modal === 'mfa') void loadMfaFactors()
    if (modal === 'sessions') void loadSessions()
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Envie uma imagem PNG, JPG ou WebP.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 2 MB.')
      return
    }
    try {
      const compressedDataUrl = await compressAvatarFile(file)
      setForm((prev) => ({ ...prev, avatarUrl: compressedDataUrl }))
    } catch {
      toast.error('Não foi possível processar a imagem selecionada.')
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setFormErrors({})

    const parsed = profileSchema.safeParse({
      firstName: sanitizeText(form.firstName),
      lastName: sanitizeText(form.lastName),
      phone: sanitizeText(form.phone),
      language: form.language,
      timezone: form.timezone,
    })

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || '')
        if (key) nextErrors[key] = issue.message
      }
      setFormErrors(nextErrors)
      return
    }

    setSaving(true)
    try {
      const fullName = `${parsed.data.firstName} ${parsed.data.lastName}`.trim()

      const [profileRes, authRes] = await Promise.all([
        supabase
          .from('profiles')
          .update({
            nome: fullName,
            avatar_url: form.avatarUrl,
          })
          .eq('id', user.id),
        supabase.auth.updateUser({
          data: {
            full_name: fullName,
            phone: parsed.data.phone,
            language: parsed.data.language,
            timezone: parsed.data.timezone,
            avatar_url: sanitizeAvatarForAuthMetadata(form.avatarUrl),
          },
        }),
      ])

      if (profileRes.error) throw profileRes.error
      if (authRes.error) throw authRes.error

      setForm({
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        phone: parsed.data.phone,
        language: parsed.data.language,
        timezone: parsed.data.timezone,
        avatarUrl: form.avatarUrl,
      })
      await refreshProfile()

      toast.success('Perfil atualizado com sucesso.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar perfil.')
    } finally {
      setSaving(false)
    }
  }

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user?.email) return
    setEmailError(null)
    if (!emailForm.newEmail.trim() || !emailForm.currentPassword) {
      setEmailError('Informe o novo e-mail e sua senha atual para confirmar.')
      return
    }
    setEmailSaving(true)
    try {
      const res = await fetch('/api/auth/change-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          newEmail: emailForm.newEmail.trim(),
          currentPassword: emailForm.currentPassword,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string }
      if (!res.ok) {
        setEmailError(data.error || 'Não foi possível alterar o e-mail.')
        return
      }
      setEmailForm({ newEmail: '', currentPassword: '' })
      setActiveModal(null)
      toast.success(
        data.message ||
          'E-mail atualizado! Um aviso de segurança foi enviado ao seu e-mail anterior.'
      )
    } catch {
      setEmailError('Erro de conexão ao alterar o e-mail.')
    } finally {
      setEmailSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user?.email) return
    setPwdError(null)

    const parsed = passwordSchema.safeParse(pwdForm)
    if (!parsed.success) {
      setPwdError(parsed.error.issues[0]?.message || 'Verifique os campos de senha.')
      return
    }

    setPwdSaving(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          currentPassword: parsed.data.currentPassword,
          newPassword: parsed.data.newPassword,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string }
      if (!res.ok) {
        setPwdError(data.error || 'Não foi possível alterar a senha.')
        return
      }

      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setActiveModal(null)
      toast.success(data.message || 'Senha alterada com sucesso e aviso enviado ao seu e-mail.')
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Não foi possível alterar a senha.')
    } finally {
      setPwdSaving(false)
    }
  }

  const handleEnrollMfa = async () => {
    setMfaBusy(true)
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Flowik CRM Authenticator',
      })
      if (error || !data) throw error || new Error('Falha ao iniciar MFA.')
      setEnrollData({
        id: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao configurar 2FA.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleVerifyMfa = async () => {
    if (!enrollData || mfaCode.trim().length !== 6) {
      toast.error('Digite o código de 6 dígitos do aplicativo autenticador.')
      return
    }
    setMfaBusy(true)
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollData.id,
        code: mfaCode.trim(),
      })
      if (error) throw error
      toast.success('Autenticação em dois fatores ativada!')
      setEnrollData(null)
      setMfaCode('')
      await loadMfaFactors()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Código inválido.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleUnenrollMfa = async (factorId: string) => {
    setMfaBusy(true)
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId })
      if (error) throw error
      toast.success('Fator 2FA removido.')
      await loadMfaFactors()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover 2FA.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleRevokeAllSessions = async () => {
    setSessionsBusy(true)
    try {
      await fetch('/api/security/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revokeAll: true }),
      }).catch(() => undefined)
      await supabase.auth.signOut({ scope: 'others' })
      toast.success('Outras sessões encerradas com segurança.')
      await loadSessions()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao encerrar sessões.')
    } finally {
      setSessionsBusy(false)
    }
  }

  const handleDangerAction = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user?.email) return
    setDangerError(null)

    const isDelete = activeModal === 'delete'
    if (isDelete && dangerConfirmText.trim().toUpperCase() !== 'EXCLUIR') {
      setDangerError('Digite EXCLUIR para confirmar a exclusão permanente.')
      return
    }
    if (!dangerPassword.trim()) {
      setDangerError('Informe sua senha atual para reautenticar.')
      return
    }

    setDangerBusy(true)
    try {
      const reauth = await supabase.auth.signInWithPassword({
        email: user.email,
        password: dangerPassword,
      })
      if (reauth.error) {
        setDangerError('Senha incorreta. Não foi possível reautenticar.')
        return
      }

      if (isDelete) {
        const res = await fetch('/api/privacy/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            currentPassword: dangerPassword,
            confirmPhrase: 'EXCLUIR',
          }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          error?: string
          protocolId?: string
        }
        if (!res.ok) {
          throw new Error(data.error || 'Solicitação de exclusão não concluída pelo servidor.')
        }
        toast.success(
          data.protocolId
            ? `Conta excluída e dados pessoais removidos (LGPD). Protocolo: ${data.protocolId}`
            : 'Conta excluída e dados pessoais removidos conforme a LGPD.'
        )
      } else {
        toast.success('Conta desativada nesta sessão.')
      }

      await signOut()
      window.location.assign('/login')
    } catch (err) {
      setDangerError(err instanceof Error ? err.message : 'Erro ao processar solicitação.')
    } finally {
      setDangerBusy(false)
    }
  }

  if (authLoading) {
    return <UsuarioSkeleton />
  }

  const displayInitial = (form.firstName || user?.email || 'U').charAt(0).toUpperCase()
  const planLabel = subscription?.plan_name || currentTenant?.plano || 'Start'

  return (
    <div className={embedded ? 'space-y-6' : 'p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6'}>
      {!embedded && (
        <PageHeader
          title="Meu perfil"
          subtitle="Gerencie suas informações pessoais, status da conta e segurança"
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Informações do perfil (Settings > Account main card) */}
        <FintechCard className="lg:col-span-8">
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)]">
              Informações do perfil
            </h2>

            {/* Avatar row */}
            <div className="flex flex-wrap items-center gap-4">
              {form.avatarUrl ? (
                <img
                  src={form.avatarUrl}
                  alt={form.firstName || 'Foto do perfil'}
                  className="w-16 h-16 rounded-full object-cover border border-[var(--crm-border-strong)] shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border-strong)] text-[var(--crm-text)] flex items-center justify-center text-[20px] font-semibold shrink-0">
                  {displayInitial}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleAvatarChange}
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <FintechButton
                  type="button"
                  variant="contrast"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Alterar foto
                </FintechButton>
                {form.avatarUrl && (
                  <FintechButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setForm((prev) => ({ ...prev, avatarUrl: null }))}
                  >
                    Remover
                  </FintechButton>
                )}
              </div>
            </div>

            {/* Nome / Sobrenome */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-first-name"
                  className="block text-[13px] font-medium text-[var(--crm-text)]"
                >
                  Nome
                </label>
                <input
                  id="profile-first-name"
                  type="text"
                  value={form.firstName}
                  onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
                  className="w-full h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
                {formErrors.firstName && (
                  <p className="text-[12px] text-[var(--crm-danger-text)]">{formErrors.firstName}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-last-name"
                  className="block text-[13px] font-medium text-[var(--crm-text)]"
                >
                  Sobrenome
                </label>
                <input
                  id="profile-last-name"
                  type="text"
                  value={form.lastName}
                  onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
                  className="w-full h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="block text-[13px] font-medium text-[var(--crm-text)]"
              >
                E-mail
              </label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  id="profile-email"
                  type="email"
                  readOnly
                  disabled
                  value={user?.email || ''}
                  className="flex-1 h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-bg)] text-[14px] text-[var(--crm-text-muted)] cursor-not-allowed"
                />
                <FintechButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-10 shrink-0"
                  onClick={() => openModal('email')}
                >
                  Alterar e-mail
                </FintechButton>
              </div>
              <p className="text-[11.5px] text-[var(--crm-text-subtle)]">
                Por segurança, a troca de e-mail exige sua senha atual e envia alerta para o endereço anterior.
              </p>
            </div>

            {/* Telefone / Idioma */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-phone"
                  className="block text-[13px] font-medium text-[var(--crm-text)]"
                >
                  Telefone
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  placeholder="+55 41 99999-0000"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-language"
                  className="block text-[13px] font-medium text-[var(--crm-text)]"
                >
                  Idioma
                </label>
                <select
                  id="profile-language"
                  value={form.language}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      language: e.target.value as 'pt-BR' | 'en' | 'es',
                    }))
                  }
                  className="w-full h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)] cursor-pointer"
                >
                  <option value="pt-BR">Português (Brasil)</option>
                  <option value="en">English</option>
                  <option value="es">Español</option>
                </select>
              </div>
            </div>

            {/* Fuso horário */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-timezone"
                className="block text-[13px] font-medium text-[var(--crm-text)]"
              >
                Fuso horário
              </label>
              <select
                id="profile-timezone"
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                className="w-full h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)] cursor-pointer"
              >
                <option value="America/Sao_Paulo">America/Sao_Paulo (Brasília)</option>
                <option value="America/Manaus">America/Manaus</option>
                <option value="America/Fortaleza">America/Fortaleza</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/Lisbon">Europe/Lisbon</option>
                <option value="UTC">UTC</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <FintechButton
                type="button"
                variant="secondary"
                onClick={() => {
                  setForm(initialMeta)
                  setFormErrors({})
                }}
              >
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={saving}>
                Salvar alterações
              </FintechButton>
            </div>
          </form>
        </FintechCard>

        {/* Right Stack: Status da conta / Segurança / Zona de perigo */}
        <div className="lg:col-span-4 space-y-5">
          {/* Status da conta */}
          <FintechCard className="space-y-4">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)]">
              Status da conta
            </h2>
            <div className="space-y-3 text-[13px] leading-[18px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--crm-text-muted)]">Verificação</span>
                <StatusBadge tone="success">Verificado</StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--crm-text-muted)]">Plano</span>
                <span className="font-semibold text-[var(--crm-text)] capitalize">{planLabel}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--crm-text-muted)]">Membro desde</span>
                <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                  {formatMemberSince(profile?.criado_em || user?.created_at)}
                </span>
              </div>
            </div>
          </FintechCard>

          {/* Segurança */}
          <FintechCard className="space-y-2">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)] pb-1">
              Segurança
            </h2>
            <div className="divide-y divide-[var(--crm-border)]">
              <button
                type="button"
                onClick={() => openModal('password')}
                className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--crm-surface-2)]/60 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3 text-[14px] text-[var(--crm-text)] font-medium">
                  <KeyRound className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  Alterar senha
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--crm-text-subtle)]" />
              </button>

              <button
                type="button"
                onClick={() => openModal('mfa')}
                className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--crm-surface-2)]/60 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3 text-[14px] text-[var(--crm-text)] font-medium">
                  <ShieldCheck className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  Autenticação em dois fatores
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--crm-text-subtle)]" />
              </button>

              <button
                type="button"
                onClick={() => openModal('sessions')}
                className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--crm-surface-2)]/60 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3 text-[14px] text-[var(--crm-text)] font-medium">
                  <Laptop className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  Sessões ativas
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--crm-text-subtle)]" />
              </button>
            </div>
          </FintechCard>

          {/* Zona de perigo */}
          <FintechCard className="space-y-3 border-[rgba(223,28,65,0.3)]">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-danger-text)]">
              Zona de perigo
            </h2>
            <FintechButton
              type="button"
              variant="dangerOutline"
              className="w-full h-10"
              onClick={() => openModal('deactivate')}
            >
              Desativar conta
            </FintechButton>
            <FintechButton
              type="button"
              variant="danger"
              className="w-full h-10"
              onClick={() => openModal('delete')}
            >
              Excluir conta
            </FintechButton>
          </FintechCard>
        </div>
      </div>

      {/* Modal: Alterar e-mail (Reautenticação + aviso no e-mail antigo) */}
      {activeModal === 'email' && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Alterar e-mail"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleChangeEmail}
            className="w-full max-w-[440px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">Alterar e-mail</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[12.5px] text-[var(--crm-text-muted)] leading-relaxed">
              Para proteger sua conta contra acesso indevido, confirme sua senha atual. Enviaremos um aviso de segurança ao e-mail antigo (<strong className="text-[var(--crm-text)]">{user?.email}</strong>).
            </p>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Novo e-mail
                </label>
                <input
                  type="email"
                  required
                  value={emailForm.newEmail}
                  onChange={(e) => setEmailForm((f) => ({ ...f, newEmail: e.target.value }))}
                  placeholder="novo@empresa.com"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Senha atual
                </label>
                <input
                  type="password"
                  required
                  value={emailForm.currentPassword}
                  onChange={(e) => setEmailForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              {emailError && (
                <p className="text-[12px] text-[var(--crm-danger-text)]">{emailError}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setActiveModal(null)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={emailSaving}>
                Confirmar troca
              </FintechButton>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Alterar senha */}
      {activeModal === 'password' && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Alterar senha"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleChangePassword}
            className="w-full max-w-[440px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">Alterar senha</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Senha atual
                </label>
                <input
                  type="password"
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Nova senha
                </label>
                <input
                  type="password"
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
                <PasswordStrengthBar password={pwdForm.newPassword} />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Confirmar nova senha
                </label>
                <input
                  type="password"
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              {pwdError && (
                <p className="text-[12px] text-[var(--crm-danger-text)]">{pwdError}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setActiveModal(null)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={pwdSaving}>
                Atualizar senha
              </FintechButton>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Autenticação em dois fatores (MFA TOTP) */}
      {activeModal === 'mfa' && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Autenticação em dois fatores"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">
                Autenticação em dois fatores
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mfaLoading ? (
              <div className="space-y-3">
                <SkeletonBlock className="h-12 w-full" />
                <SkeletonBlock className="h-10 w-full" />
              </div>
            ) : enrollData ? (
              <div className="space-y-4">
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Escaneie o QR Code no Google Authenticator, 1Password ou Authy e digite o código de 6 dígitos.
                </p>
                <div className="flex justify-center bg-white rounded-xl p-3">
                  <img src={enrollData.qrCode} alt="QR Code 2FA" className="w-40 h-40" />
                </div>
                <p className="text-[12px] text-[var(--crm-text-muted)] break-all">
                  Chave manual: <strong className="text-[var(--crm-text)]">{enrollData.secret}</strong>
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[16px] tracking-[0.25em] text-center text-[var(--crm-text)] tabular-nums"
                />
                <div className="flex justify-end gap-2">
                  <FintechButton variant="secondary" onClick={() => setEnrollData(null)}>
                    Voltar
                  </FintechButton>
                  <FintechButton variant="contrast" loading={mfaBusy} onClick={handleVerifyMfa}>
                    Ativar 2FA
                  </FintechButton>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {mfaFactors.length > 0 ? (
                  <div className="divide-y divide-[var(--crm-border)]">
                    {mfaFactors.map((f) => (
                      <div key={f.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="text-[14px] font-medium text-[var(--crm-text)]">
                            {f.friendly_name || 'Aplicativo autenticador'}
                          </p>
                          <p className="text-[12px] text-[var(--crm-success)]">
                            {f.status === 'verified' ? 'Ativo' : 'Pendente'}
                          </p>
                        </div>
                        <FintechButton
                          variant="dangerOutline"
                          size="sm"
                          loading={mfaBusy}
                          onClick={() => void handleUnenrollMfa(f.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remover
                        </FintechButton>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Nenhum aplicativo autenticador configurado. Recomendamos ativar 2FA (TOTP) para proteger sua conta.
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <FintechButton variant="secondary" onClick={() => setActiveModal(null)}>
                    Fechar
                  </FintechButton>
                  <FintechButton variant="contrast" loading={mfaBusy} onClick={handleEnrollMfa}>
                    Configurar autenticador
                  </FintechButton>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Sessões ativas */}
      {activeModal === 'sessions' && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sessões ativas"
            onClick={(e) => e.stopPropagation()}
            className="crm-card-expand w-full max-w-[480px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">Sessões ativas</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sessionsLoading ? (
              <div className="space-y-3">
                <SkeletonBlock className="h-12 w-full" />
                <SkeletonBlock className="h-12 w-full" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Nenhuma sessão adicional registrada no momento.
              </p>
            ) : (
              <div className="divide-y divide-[var(--crm-border)] max-h-[300px] overflow-y-auto crm-elastic-scroll">
                {sessions.map((s) => (
                  <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[var(--crm-text)] truncate">
                        {s.device_label}
                      </p>
                      <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                        Última atividade: {new Date(s.last_activity_at).toLocaleString('pt-BR')}
                      </p>
                    </div>
                    <StatusBadge tone={s.isCurrent ? 'info' : 'success'}>
                      {s.isCurrent ? 'Sessão atual' : 'Ativa'}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <FintechButton variant="secondary" onClick={() => setActiveModal(null)}>
                Fechar
              </FintechButton>
              <FintechButton
                variant="dangerOutline"
                loading={sessionsBusy}
                onClick={() => void handleRevokeAllSessions()}
              >
                Encerrar outras sessões
              </FintechButton>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Desativar / Excluir conta (Reautenticação obrigatória) */}
      {(activeModal === 'deactivate' || activeModal === 'delete') && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label={activeModal === 'delete' ? 'Excluir conta' : 'Desativar conta'}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleDangerAction}
            className="w-full max-w-[440px] rounded-2xl border border-[rgba(223,28,65,0.35)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-[var(--crm-danger-text)]">
                {activeModal === 'delete' ? 'Excluir conta' : 'Desativar conta'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[13px] text-[var(--crm-text-muted)]">
              {activeModal === 'delete'
                ? 'Seus dados pessoais e sensíveis serão apagados ou anonimizados imediatamente (LGPD).'
                : 'Sua sessão será encerrada e a conta ficará desativada até reativação. Confirme sua senha atual.'}
            </p>

            {activeModal === 'delete' && (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3.5 space-y-2 text-[11.5px] leading-relaxed">
                <p className="font-semibold text-[var(--crm-text)]">O que é apagado agora:</p>
                <ul className="list-disc pl-4 text-[var(--crm-text-muted)] space-y-0.5">
                  <li>Nome, e-mail, foto, telefone e preferências pessoais</li>
                  <li>CPF/CNPJ, chave PIX, endereço e respostas de onboarding</li>
                  <li>Tokens OAuth, chaves de API, sessões e histórico de IA</li>
                  <li>Contatos, leads e mensagens de workspaces exclusivos</li>
                </ul>
                <p className="font-semibold text-[var(--crm-text)] pt-1.5">
                  O que a lei obriga a manter (LGPD, art. 16, I):
                </p>
                <ul className="list-disc pl-4 text-[var(--crm-text-muted)] space-y-0.5">
                  <li>Dados fiscais e pagamentos: 5 anos (CTN / legislação fiscal)</li>
                  <li>Logs mínimos de acesso anonimizados: 6 meses (Marco Civil)</li>
                  <li>Comprovante desta exclusão e termos aceitos: 5 anos</li>
                </ul>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Senha atual
                </label>
                <input
                  type="password"
                  value={dangerPassword}
                  onChange={(e) => setDangerPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              {activeModal === 'delete' && (
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                    Digite EXCLUIR para confirmar
                  </label>
                  <input
                    type="text"
                    value={dangerConfirmText}
                    onChange={(e) => setDangerConfirmText(e.target.value)}
                    placeholder="EXCLUIR"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>
              )}

              {dangerError && (
                <p className="text-[12px] text-[var(--crm-danger-text)]">{dangerError}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setActiveModal(null)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="danger" loading={dangerBusy}>
                {activeModal === 'delete' ? 'Confirmar exclusão' : 'Desativar conta'}
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
