import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { BrandLogo } from '@/components/BrandLogo'
import { toast } from 'sonner'
import { Loader2, Lock, Mail, User, ShieldCheck } from 'lucide-react'

export function LoginPage() {
  const { user, loading: authLoading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const [nome, setNome] = useState('')
  const [loading, setLoading] = useState(false)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!authLoading && user) {
      navigate('/dashboard', { replace: true })
    }
  }, [user, authLoading, navigate])

  const handleGoogleLogin = async () => {
    setLoading(true)
    setInfoMsg(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/crm/dashboard`,
        queryParams: { access_type: 'offline', prompt: 'select_account' },
      },
    })
    if (error) {
      toast.error(error.message)
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setInfoMsg(null)

    try {
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        })
        if (error) throw error
        setInfoMsg('Enviamos um link de recuperação para o seu e-mail.')
        toast.success('E-mail de recuperação enviado!')
        setMode('login')
        return
      }

      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              nome: nome.trim() || email.split('@')[0],
              full_name: nome.trim() || email.split('@')[0],
            },
          },
        })
        if (error) throw error

        if (data.session) {
          toast.success('Conta criada com sucesso!')
          navigate('/dashboard', { replace: true })
        } else {
          setInfoMsg('Conta criada! Verifique sua caixa de e-mail para confirmar e entrar.')
          setMode('login')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) {
          toast.error('E-mail ou senha incorretos.')
          return
        }
        navigate('/dashboard', { replace: true })
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao autenticar.'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#060609] text-[#F5F5F7] p-4 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '26px 26px, 42px 42px',
          backgroundPosition: '0 0, 13px 19px',
          WebkitMaskImage:
            'radial-gradient(ellipse 80% 70% at 50% 24%, black 18%, transparent 84%)',
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 24%, black 18%, transparent 84%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'linear-gradient(132deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.04) 14%, transparent 34%), linear-gradient(142deg, rgba(255,255,255,0.08) 0%, transparent 45%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-[680px] h-[360px] blur-3xl opacity-65"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 0%, rgba(124,58,237,0.34), rgba(37,99,235,0.12) 48%, transparent 76%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/[0.10] bg-[#0B0B11]/85 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] p-7 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo layout="vertical" />
          <p className="text-xs text-white/60">
            {mode === 'forgot'
              ? 'Recupere o acesso à sua conta FLOWIK CRM'
              : mode === 'signup'
              ? 'Crie sua conta para acessar o workspace'
              : 'Entre no seu workspace multi-tenant'}
          </p>
        </div>

        {infoMsg && (
          <div className="p-3 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/30 text-xs text-[#A4ABB8] text-center">
            {infoMsg}
          </div>
        )}

        {mode !== 'forgot' && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full py-3 px-4 rounded-xl bg-white text-[#14161F] hover:bg-white/90 font-semibold text-sm flex items-center justify-center gap-2.5 transition-all disabled:opacity-50 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continuar com Google</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-mono uppercase text-white/40">ou</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-white/60">Nome completo</label>
              <div className="relative">
                <User className="w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-white/12 bg-[#0D0D12] text-sm text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-mono text-white/60">E-mail</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@empresa.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-white/12 bg-[#0D0D12] text-sm text-white focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono text-white/60">Senha</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="text-[11px] text-[#A4ABB8] hover:text-white cursor-pointer"
                  >
                    Esqueci minha senha
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-white/12 bg-[#0D0D12] text-sm text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === 'forgot'
                ? 'Enviar link de recuperação'
                : mode === 'signup'
                ? 'Criar conta'
                : 'Entrar'}
            </span>
          </button>
        </form>

        <div className="pt-3 border-t border-white/10 text-center space-y-2">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login')
              setInfoMsg(null)
            }}
            className="text-xs font-medium text-[#A4ABB8] hover:text-white cursor-pointer"
          >
            {mode === 'login' ? 'Não tem conta? Criar agora' : 'Já possui conta? Entrar'}
          </button>
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-white/40">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Supabase Auth • Multi-Tenant</span>
          </div>
        </div>
      </div>
    </div>
  )
}
