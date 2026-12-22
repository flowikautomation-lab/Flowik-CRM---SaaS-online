// REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO
// Shared authentication, tenant access, device revocation, and term acceptance guard
// for all Chrome Extension Edge Functions.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from './cors.ts'

export type ExtensionSlug = 'meet_assistant' | 'maps_leads'

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function randomTokenBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  let str = ''
  for (const b of bytes) str += String.fromCharCode(b)
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export interface ExtensionAuthContext {
  admin: SupabaseClient
  deviceId: string
  tenantId: string
  userId: string
  extensionSlug: ExtensionSlug
  access: 'pago' | 'trial'
  isSuperAdmin: boolean
  latestTermVersion: number
  termAccepted: boolean
}

export function extensionCorsHeaders(): Record<string, string> {
  return {
    ...corsHeaders,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-extension-token',
    'Cache-Control': 'no-store',
  }
}

export function extJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...extensionCorsHeaders(), 'Content-Type': 'application/json' },
  })
}

export function getServiceAdminClient(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}

/**
 * Validates:
 *   1. Active device token (SHA-256 hash lookup in extension_devices)
 *   2. User still an active member of the tenant
 *   3. Tenant access != 'bloqueado'
 *   4. Latest term version accepted (unless requireTerm === false)
 */
export async function authenticateExtensionRequest(
  req: Request,
  expectedSlug: ExtensionSlug,
  opts?: { requireTerm?: boolean }
): Promise<ExtensionAuthContext | Response> {
  const requireTerm = opts?.requireTerm ?? true
  const rawToken =
    req.headers.get('x-extension-token')?.trim() ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    ''

  if (!rawToken || rawToken.length < 24) {
    return extJson({ error: 'Token de dispositivo ausente ou inválido.', code: 'unauthorized' }, 401)
  }

  const admin = getServiceAdminClient()
  const tokenHash = await sha256Hex(rawToken)

  const { data: device } = await admin
    .from('extension_devices')
    .select('id, tenant_id, user_id, extension_slug, status')
    .eq('token_hash', tokenHash)
    .maybeSingle()

  if (!device || device.status !== 'ativo' || device.extension_slug !== expectedSlug) {
    return extJson(
      { error: 'Dispositivo revogado ou não autorizado.', code: 'device_revoked' },
      401
    )
  }

  // Verify user is still an active member of the tenant and super-admin status
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from('tenant_members')
      .select('role, ativo')
      .eq('tenant_id', device.tenant_id)
      .eq('user_id', device.user_id)
      .maybeSingle(),
    admin
      .from('profiles')
      .select('is_super_admin')
      .eq('id', device.user_id)
      .maybeSingle(),
  ])

  const isSuperAdmin = profile?.is_super_admin === true
  if (!isSuperAdmin) {
    return extJson(
      { error: 'Extensão reservada exclusivamente ao administrador Flowik.', code: 'admin_only' },
      403
    )
  }

  if (!member || member.ativo === false) {
    return extJson(
      { error: 'Usuário sem acesso ativo a este workspace.', code: 'member_inactive' },
      403
    )
  }

  // Verify workspace subscription / trial access (super-admin bypasses block for private use)
  const { data: accessRaw } = await admin.rpc('tenant_access_internal', {
    p_tenant: device.tenant_id,
  })
  const access = String(accessRaw || 'bloqueado')
  if (!isSuperAdmin && access === 'bloqueado') {
    return extJson(
      { error: 'Assinatura ou período de teste expirado.', code: 'acesso_bloqueado' },
      403
    )
  }

  // Verify latest term document acceptance (super-admin bypasses friction for private use)
  const { data: latestTerm } = await admin
    .from('term_documents')
    .select('versao')
    .eq('extension_slug', expectedSlug)
    .order('versao', { ascending: false })
    .limit(1)
    .maybeSingle()

  const latestTermVersion = latestTerm?.versao ?? 1
  let termAccepted = isSuperAdmin
  if (!isSuperAdmin) {
    const { data: acceptance } = await admin
      .from('term_acceptances')
      .select('id')
      .eq('user_id', device.user_id)
      .eq('tenant_id', device.tenant_id)
      .eq('extension_slug', expectedSlug)
      .eq('versao', latestTermVersion)
      .maybeSingle()
    termAccepted = Boolean(acceptance?.id)
  }

  if (requireTerm && !termAccepted) {
    return extJson(
      {
        error: 'É necessário aceitar a versão vigente do termo de compromisso antes de continuar.',
        code: 'term_required',
        required_version: latestTermVersion,
      },
      403
    )
  }

  await admin
    .from('extension_devices')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', device.id)

  return {
    admin,
    deviceId: device.id,
    tenantId: device.tenant_id,
    userId: device.user_id,
    extensionSlug: expectedSlug,
    access: isSuperAdmin || access !== 'trial' ? 'pago' : 'trial',
    isSuperAdmin,
    latestTermVersion,
    termAccepted,
  }
}

export { jsonResponse }
