import {
  extJson,
  extensionCorsHeaders,
  getServiceAdminClient,
  randomTokenBase64Url,
  sha256Hex,
  type ExtensionSlug,
} from '../_shared/extension-auth.ts'

const VALID_SLUGS: ExtensionSlug[] = ['meet_assistant', 'maps_leads']

/**
 * POST /functions/v1/extension-pair
 * Exchanges a one-time 10-minute pairing code for a per-device bearer token.
 * Only the SHA-256 hash of both pairing code and device token are stored in Postgres.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })
  if (req.method !== 'POST') return extJson({ error: 'Method not allowed' }, 405)

  try {
    const body = (await req.json().catch(() => ({}))) as {
      code?: string
      extension_slug?: string
      device_name?: string
    }

    const rawCode = String(body.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
    const slug = String(body.extension_slug || '').trim() as ExtensionSlug
    const deviceName = String(body.device_name || 'Chrome').trim().slice(0, 80) || 'Chrome'

    if (!rawCode || rawCode.length < 6) {
      return extJson({ error: 'Código de pareamento inválido.' }, 400)
    }
    if (!VALID_SLUGS.includes(slug)) {
      return extJson({ error: 'Extensão inválida.' }, 400)
    }

    const admin = getServiceAdminClient()
    const codeHash = await sha256Hex(rawCode)

    const { data: pairing } = await admin
      .from('pairing_codes')
      .select('id, tenant_id, user_id, extension_slug, expires_at, consumed_at')
      .eq('code_hash', codeHash)
      .maybeSingle()

    if (!pairing || pairing.extension_slug !== slug) {
      return extJson({ error: 'Código de pareamento não encontrado.' }, 404)
    }
    if (pairing.consumed_at) {
      return extJson({ error: 'Este código já foi utilizado. Gere um novo no CRM.' }, 409)
    }
    if (new Date(pairing.expires_at).getTime() <= Date.now()) {
      return extJson({ error: 'Código expirado. Gere um novo no CRM.' }, 410)
    }

    // Verify membership, super-admin status & workspace access
    const [{ data: member }, { data: profile }] = await Promise.all([
      admin
        .from('tenant_members')
        .select('role, ativo')
        .eq('tenant_id', pairing.tenant_id)
        .eq('user_id', pairing.user_id)
        .maybeSingle(),
      admin
        .from('profiles')
        .select('is_super_admin')
        .eq('id', pairing.user_id)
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
      return extJson({ error: 'Usuário sem acesso ativo ao workspace.' }, 403)
    }

    const { data: access } = await admin.rpc('tenant_access_internal', {
      p_tenant: pairing.tenant_id,
    })
    if (!isSuperAdmin && String(access || 'bloqueado') === 'bloqueado') {
      return extJson({ error: 'Workspace com acesso bloqueado.' }, 403)
    }

    // Consume code atomically
    const { data: consumed, error: cErr } = await admin
      .from('pairing_codes')
      .update({ consumed_at: new Date().toISOString() })
      .eq('id', pairing.id)
      .is('consumed_at', null)
      .select('id')
      .maybeSingle()

    if (cErr || !consumed) {
      return extJson({ error: 'Código já foi consumido.' }, 409)
    }

    const rawDeviceToken = `fwk_ext_${randomTokenBase64Url(32)}`
    const tokenHash = await sha256Hex(rawDeviceToken)

    const { data: device, error: dErr } = await admin
      .from('extension_devices')
      .insert({
        tenant_id: pairing.tenant_id,
        user_id: pairing.user_id,
        extension_slug: slug,
        device_name: deviceName,
        token_hash: tokenHash,
        status: 'ativo',
        last_seen_at: new Date().toISOString(),
      })
      .select('id, device_name, created_at')
      .single()

    if (dErr || !device) {
      return extJson({ error: 'Erro ao registrar dispositivo.' }, 500)
    }

    const [{ data: tenant }, { data: latestTerm }] = await Promise.all([
      admin.from('tenants').select('nome').eq('id', pairing.tenant_id).maybeSingle(),
      admin
        .from('term_documents')
        .select('versao, titulo, texto')
        .eq('extension_slug', slug)
        .order('versao', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    let termAccepted = isSuperAdmin
    if (!isSuperAdmin && latestTerm) {
      const { data: acc } = await admin
        .from('term_acceptances')
        .select('id')
        .eq('user_id', pairing.user_id)
        .eq('tenant_id', pairing.tenant_id)
        .eq('extension_slug', slug)
        .eq('versao', latestTerm.versao)
        .maybeSingle()
      termAccepted = Boolean(acc?.id)
    }

    return extJson({
      ok: true,
      device_token: rawDeviceToken,
      device_id: device.id,
      tenant_name: tenant?.nome || 'Flowik CRM',
      extension_slug: slug,
      access: String(access || 'trial'),
      term_accepted: termAccepted,
      latest_term: latestTerm || null,
    })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
