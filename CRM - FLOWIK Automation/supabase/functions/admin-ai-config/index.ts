import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { decryptSecret, encryptSecret, maskSecret } from '../_shared/crypto.ts'

type AIProvider = 'openai' | 'gemini' | 'anthropic' | 'openai_compatible'

const VALID_PROVIDERS: AIProvider[] = ['openai', 'gemini', 'anthropic', 'openai_compatible']

function normalizeBaseUrl(url: string | null | undefined, fallback: string): string {
  const clean = (url || '').trim().replace(/\/+$/, '')
  return clean || fallback
}

function isValidHttpUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

async function testProviderConnection(params: {
  provider: AIProvider
  model: string
  baseUrl: string | null
  apiKey: string
}): Promise<{ ok: boolean; latency_ms: number; preview?: string; error?: string }> {
  const start = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)

  try {
    const { provider, model, baseUrl, apiKey } = params

    if (provider === 'openai' || provider === 'openai_compatible') {
      const base = normalizeBaseUrl(baseUrl, 'https://api.openai.com/v1')
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Responda apenas: OK' }],
          max_tokens: 16,
          temperature: 0,
        }),
      })
      const data = await res.json().catch(() => ({}))
      const latency_ms = Date.now() - start
      if (!res.ok) {
        return {
          ok: false,
          latency_ms,
          error: data?.error?.message || `HTTP ${res.status} ao testar provedor`,
        }
      }
      const preview = data?.choices?.[0]?.message?.content || 'OK'
      return { ok: true, latency_ms, preview: String(preview).slice(0, 80) }
    }

    if (provider === 'gemini') {
      const base = normalizeBaseUrl(baseUrl, 'https://generativelanguage.googleapis.com/v1beta')
      const url = `${base}/models/${encodeURIComponent(model)}:generateContent`
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Responda apenas: OK' }] }],
          generationConfig: { maxOutputTokens: 16, temperature: 0 },
        }),
      })
      const data = await res.json().catch(() => ({}))
      const latency_ms = Date.now() - start
      if (!res.ok) {
        return {
          ok: false,
          latency_ms,
          error: data?.error?.message || `HTTP ${res.status} ao testar Gemini`,
        }
      }
      const preview = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'OK'
      return { ok: true, latency_ms, preview: String(preview).slice(0, 80) }
    }

    if (provider === 'anthropic') {
      const base = normalizeBaseUrl(baseUrl, 'https://api.anthropic.com/v1')
      const res = await fetch(`${base}/messages`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Responda apenas: OK' }],
        }),
      })
      const data = await res.json().catch(() => ({}))
      const latency_ms = Date.now() - start
      if (!res.ok) {
        return {
          ok: false,
          latency_ms,
          error: data?.error?.message || `HTTP ${res.status} ao testar Anthropic`,
        }
      }
      const preview = data?.content?.[0]?.text || 'OK'
      return { ok: true, latency_ms, preview: String(preview).slice(0, 80) }
    }

    return { ok: false, latency_ms: Date.now() - start, error: 'Provedor não suportado' }
  } catch (err) {
    const latency_ms = Date.now() - start
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, latency_ms, error: 'Tempo limite (15s) atingido ao conectar no provedor' }
    }
    return {
      ok: false,
      latency_ms,
      error: err instanceof Error ? err.message : 'Falha na conexão com provedor',
    }
  } finally {
    clearTimeout(timer)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autenticado' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userErr } = await userClient.auth.getUser()
    if (userErr || !userData?.user) {
      return jsonResponse({ error: 'Sessão inválida' }, 401)
    }

    const { data: isSuper } = await userClient.rpc('is_super_admin')
    if (!isSuper) {
      return jsonResponse({ error: 'Acesso restrito ao Super Administrador' }, 403)
    }

    const admin = createClient(supabaseUrl, serviceKey)
    const body = await req.json().catch(() => ({}))
    const action = String(body.action || 'get')

    if (action === 'get') {
      const { data, error } = await admin
        .from('platform_ai_settings')
        .select('provider, model, base_url, api_key_masked, ativo, max_output_tokens, atualizado_em')
        .eq('id', true)
        .maybeSingle()

      if (error) throw error

      return jsonResponse({
        configured: Boolean(data),
        provider: data?.provider || 'openai',
        model: data?.model || 'gpt-4o-mini',
        base_url: data?.base_url || '',
        api_key_masked: data?.api_key_masked || '',
        ativo: data?.ativo ?? false,
        max_output_tokens: data?.max_output_tokens ?? 1500,
        atualizado_em: data?.atualizado_em ?? null,
      })
    }

    if (action === 'save') {
      const provider = String(body.provider || '') as AIProvider
      const model = String(body.model || '').trim()
      const baseUrlRaw = typeof body.base_url === 'string' ? body.base_url.trim() : ''
      const apiKeyRaw = typeof body.api_key === 'string' ? body.api_key.trim() : ''
      const ativo = Boolean(body.ativo)
      const maxTokensRaw = Number(body.max_output_tokens || 1500)
      const maxOutputTokens = Math.min(4096, Math.max(256, Number.isFinite(maxTokensRaw) ? Math.round(maxTokensRaw) : 1500))

      if (!VALID_PROVIDERS.includes(provider)) {
        return jsonResponse({ error: 'Provedor de IA inválido' }, 400)
      }
      if (!model) {
        return jsonResponse({ error: 'Informe o identificador do modelo (ex: gpt-4o-mini)' }, 400)
      }
      if (provider === 'openai_compatible' && !baseUrlRaw) {
        return jsonResponse({ error: 'URL Base é obrigatória para provedor OpenAI Compatível' }, 400)
      }
      if (baseUrlRaw && !isValidHttpUrl(baseUrlRaw)) {
        return jsonResponse({ error: 'URL Base inválida (use https:// ou http://)' }, 400)
      }

      const { data: existing } = await admin
        .from('platform_ai_settings')
        .select('api_key_encrypted, api_key_masked')
        .eq('id', true)
        .maybeSingle()

      let encryptedKey = existing?.api_key_encrypted || ''
      let maskedKey = existing?.api_key_masked || ''

      if (apiKeyRaw) {
        encryptedKey = await encryptSecret(apiKeyRaw)
        maskedKey = maskSecret(apiKeyRaw)
      } else if (!encryptedKey) {
        return jsonResponse({ error: 'Informe a API Key do provedor de IA' }, 400)
      }

      const { data: saved, error: saveErr } = await admin
        .from('platform_ai_settings')
        .upsert(
          {
            id: true,
            provider,
            model,
            base_url: baseUrlRaw || null,
            api_key_encrypted: encryptedKey,
            api_key_masked: maskedKey,
            ativo,
            max_output_tokens: maxOutputTokens,
            atualizado_por: userData.user.id,
          },
          { onConflict: 'id' }
        )
        .select('provider, model, base_url, api_key_masked, ativo, max_output_tokens, atualizado_em')
        .single()

      if (saveErr) throw saveErr

      return jsonResponse({
        ok: true,
        configured: true,
        ...saved,
      })
    }

    if (action === 'test') {
      const provider = String(body.provider || 'openai') as AIProvider
      const model = String(body.model || '').trim()
      const baseUrlRaw = typeof body.base_url === 'string' ? body.base_url.trim() : ''
      const apiKeyRaw = typeof body.api_key === 'string' ? body.api_key.trim() : ''

      if (!VALID_PROVIDERS.includes(provider) || !model) {
        return jsonResponse({ ok: false, error: 'Selecione um provedor e informe o modelo' })
      }
      if (baseUrlRaw && !isValidHttpUrl(baseUrlRaw)) {
        return jsonResponse({ ok: false, error: 'URL Base inválida' })
      }

      let apiKeyToUse = apiKeyRaw
      if (!apiKeyToUse) {
        const { data: existing } = await admin
          .from('platform_ai_settings')
          .select('api_key_encrypted')
          .eq('id', true)
          .maybeSingle()
        if (!existing?.api_key_encrypted) {
          return jsonResponse({ ok: false, error: 'Nenhuma API Key salva ou informada para testar' })
        }
        apiKeyToUse = await decryptSecret(existing.api_key_encrypted)
      }

      const result = await testProviderConnection({
        provider,
        model,
        baseUrl: baseUrlRaw || null,
        apiKey: apiKeyToUse,
      })

      return jsonResponse(result)
    }

    return jsonResponse({ error: 'Ação inválida' }, 400)
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
