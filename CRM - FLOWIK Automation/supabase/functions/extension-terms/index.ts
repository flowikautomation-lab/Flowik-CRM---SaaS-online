// REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO
import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
  type ExtensionSlug,
} from '../_shared/extension-auth.ts'

const VALID_SLUGS: ExtensionSlug[] = ['meet_assistant', 'maps_leads']

/**
 * GET /functions/v1/extension-terms?extension_slug=meet_assistant|maps_leads
 *   Returns the latest term document & whether this device's user accepted it.
 * POST /functions/v1/extension-terms
 *   Records an immutable append-only acceptance in public.term_acceptances.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })

  const url = new URL(req.url)
  const slugParam = (url.searchParams.get('extension_slug') || '').trim() as ExtensionSlug

  if (req.method === 'GET') {
    if (!VALID_SLUGS.includes(slugParam)) {
      return extJson({ error: 'extension_slug inválido.' }, 400)
    }
    const auth = await authenticateExtensionRequest(req, slugParam, { requireTerm: false })
    if (auth instanceof Response) return auth

    const { data: term } = await auth.admin
      .from('term_documents')
      .select('extension_slug, versao, titulo, texto, publicado_em, revisao_juridica_pendente')
      .eq('extension_slug', slugParam)
      .order('versao', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!term) return extJson({ error: 'Termo não encontrado.' }, 404)

    return extJson({
      ok: true,
      term,
      accepted: auth.isSuperAdmin ? true : auth.termAccepted,
      access: auth.access,
    })
  }

  if (req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as {
      extension_slug?: string
      versao?: number
      aceito?: boolean
    }
    const slug = String(body.extension_slug || slugParam || '').trim() as ExtensionSlug
    if (!VALID_SLUGS.includes(slug)) {
      return extJson({ error: 'extension_slug inválido.' }, 400)
    }
    if (body.aceito !== true) {
      return extJson({ error: 'Você precisa marcar a caixa "Li e aceito".' }, 400)
    }

    const auth = await authenticateExtensionRequest(req, slug, { requireTerm: false })
    if (auth instanceof Response) return auth

    const { data: term } = await auth.admin
      .from('term_documents')
      .select('versao')
      .eq('extension_slug', slug)
      .order('versao', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!term || Number(body.versao) !== term.versao) {
      return extJson(
        { error: 'A versão do termo mudou. Recarregue e leia a nova versão antes de aceitar.' },
        409
      )
    }

    const ipAddress =
      req.headers.get('cf-connecting-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      null
    const userAgent = req.headers.get('user-agent')?.slice(0, 500) || null

    const { error } = await auth.admin.from('term_acceptances').upsert(
      {
        user_id: auth.userId,
        tenant_id: auth.tenantId,
        extension_slug: slug,
        versao: term.versao,
        ip_address: ipAddress,
        user_agent: userAgent,
      },
      { onConflict: 'user_id,tenant_id,extension_slug,versao', ignoreDuplicates: true }
    )

    if (error) return extJson({ error: 'Erro ao gravar aceite.' }, 500)
    return extJson({ ok: true, accepted: true, versao: term.versao })
  }

  return extJson({ error: 'Method not allowed' }, 405)
})
