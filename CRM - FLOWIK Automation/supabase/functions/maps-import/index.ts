import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

/**
 * POST /functions/v1/maps-import
 * Body: { itens: [{ telefone, nome?, categoria?, endereco?, site?, avaliacao?, url? }] }
 * Enforces pairing token, active member, workspace access, latest term acceptance,
 * and atomic credit reservation via public.import_prospects.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })
  if (req.method !== 'POST') return extJson({ error: 'Method not allowed' }, 405)

  const auth = await authenticateExtensionRequest(req, 'maps_leads')
  if (auth instanceof Response) return auth

  try {
    const body = (await req.json().catch(() => ({}))) as {
      itens?: Array<Record<string, unknown>>
    }
    const rawItems = Array.isArray(body.itens) ? body.itens.slice(0, 1000) : []
    if (rawItems.length === 0) {
      return extJson({ error: 'Nenhum lead enviado.' }, 400)
    }

    const { data, error } = await auth.admin.rpc('import_prospects', {
      p_tenant: auth.tenantId,
      p_itens: rawItems,
    })

    if (error) {
      const msg = error.message || ''
      if (msg.includes('acesso_bloqueado')) {
        return extJson({ error: 'Assinatura ou trial expirado.', code: 'acesso_bloqueado' }, 403)
      }
      return extJson({ error: 'Erro ao importar prospects.' }, 500)
    }

    const result = (data || {}) as {
      novos?: number
      ignorados?: number
      recusados_limite?: number
      usado?: number
      limite?: number
    }

    return extJson({
      ok: true,
      ...result,
      limit_reached: Number(result.usado || 0) >= Number(result.limite || 50),
    })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
