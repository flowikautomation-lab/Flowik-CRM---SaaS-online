import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

const OBJECTION_RULES: Array<{
  categoria: string
  regex: RegExp
  respostas: string[]
  perguntaAvanco: string
}> = [
  {
    categoria: 'Preço',
    regex: /\b(caro|preço|preco|valor|orçamento|orcamento|desconto|barato|investimento)\b/i,
    respostas: [
      'Entendo o cuidado com o investimento. Posso detalhar o que está incluso no plano/produto cadastrado para você comparar o retorno esperado?',
      'Se preferir, avaliamos primeiro a opção de menor escopo do nosso catálogo oficial — sem inventar descontos fora da tabela.',
    ],
    perguntaAvanco:
      'Qual faixa de investimento ou retorno esperado faz mais sentido para vocês aprovarem ainda esta semana?',
  },
  {
    categoria: 'Prazo',
    regex: /\b(prazo|tempo|demora|urgente|rápido|rapido|semana|mês|mes|entrega)\b/i,
    respostas: [
      'Consigo confirmar o cronograma oficial com o time técnico assim que validarmos o escopo exato da sua demanda.',
      'Podemos começar pelas entregas prioritárias para gerar resultado rápido enquanto estruturamos as próximas etapas.',
    ],
    perguntaAvanco: 'Existe uma data-limite ou marco importante no seu calendário que precisamos priorizar?',
  },
  {
    categoria: 'Concorrente',
    regex: /\b(concorrente|outra empresa|já uso|ja uso|outra proposta|cotação|cotacao|comparando)\b/i,
    respostas: [
      'Ótimo comparar opções. Vale olhar principalmente suporte, prazo real e o que está incluso sem custos ocultos.',
      'Posso resumir em tópicos os diferenciais oficiais da nossa empresa para facilitar sua comparação lado a lado.',
    ],
    perguntaAvanco:
      'O que faria você escolher com segurança uma das opções na hora da decisão?',
  },
  {
    categoria: 'Confiança',
    regex: /\b(confiança|confianca|garantia|medo|risco|funciona mesmo|referência|referencia|case)\b/i,
    respostas: [
      'Sua preocupação é totalmente válida. Trabalhamos com escopo documentado e acompanhamento transparente.',
      'Prefere que eu envie as informações oficiais da empresa e próximos passos por escrito para você revisar com calma?',
    ],
    perguntaAvanco: 'Qual evidência ou informação técnica traria mais segurança para avançarmos?',
  },
  {
    categoria: 'Vou pensar',
    regex: /\b(vou pensar|pensar melhor|depois te aviso|conversar com|sócio|socio|diretoria|mais tarde)\b/i,
    respostas: [
      'Sem problemas, faz total sentido alinhar internamente. Que tal eu enviar um resumo objetivo para facilitar a conversa com seu time?',
      'Para ajudar na decisão, qual ponto específico ficou em aberto ou precisa de mais detalhes?',
    ],
    perguntaAvanco:
      'Podemos já deixar agendado um retorno rápido em 2 ou 3 dias para tirar qualquer dúvida que surgir?',
  },
]

/**
 * POST /functions/v1/meet-suggest
 * Detects sales objections in live PT-BR transcript lines and returns a concise
 * objection card grounded ONLY in real tenant products & contact context.
 * Never invents prices, discounts, deadlines, or guarantees.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })
  if (req.method !== 'POST') return extJson({ error: 'Method not allowed' }, 405)

  const auth = await authenticateExtensionRequest(req, 'meet_assistant')
  if (auth instanceof Response) return auth

  try {
    const body = (await req.json().catch(() => ({}))) as {
      meeting_id?: string
      contact_id?: string | null
      falas?: Array<{ speaker: string; text: string; ts?: string }>
      ultimo_trecho?: string
    }

    const trecho = String(body.ultimo_trecho || '').trim()
    if (!trecho) return extJson({ ok: true, card: null })

    const matched = OBJECTION_RULES.find((r) => r.regex.test(trecho))
    if (!matched) {
      return extJson({ ok: true, card: null })
    }

    const [{ data: products }, { data: agent }, { data: contact }] = await Promise.all([
      auth.admin
        .from('products')
        .select('nome, preco, categoria, descricao')
        .eq('tenant_id', auth.tenantId)
        .eq('ativo', true)
        .limit(12),
      auth.admin
        .from('ai_agents')
        .select('objecoes, empresa_info')
        .eq('tenant_id', auth.tenantId)
        .eq('ativo', true)
        .limit(1)
        .maybeSingle(),
      body.contact_id
        ? auth.admin
            .from('contacts')
            .select('nome, empresa, notas, valor_estimado')
            .eq('id', body.contact_id)
            .eq('tenant_id', auth.tenantId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    // Try custom configured objections from the tenant's AI Agent first
    const customObjecoes = Array.isArray(agent?.objecoes)
      ? (agent.objecoes as Array<{ objecao?: string; resposta?: string }>)
      : []
    const customMatch = customObjecoes.find((o) => {
      const k = (o.objecao || '').toLowerCase()
      return k && (k.includes(matched.categoria.toLowerCase()) || trecho.toLowerCase().includes(k))
    })

    const respostas = [...matched.respostas]
    if (customMatch?.resposta) {
      respostas[0] = customMatch.resposta
    }

    // Never invent price — only cite official catalog prices if matched
    const produtoRef = (products || []).slice(0, 3).map((p) => ({
      nome: p.nome,
      preco: p.preco != null ? `R$ ${Number(p.preco).toFixed(2)}` : '[preencher valor oficial]',
    }))

    if (body.meeting_id && Array.isArray(body.falas) && body.falas.length > 0) {
      await auth.admin
        .from('meetings')
        .update({ transcricao: body.falas.slice(-200) })
        .eq('id', body.meeting_id)
        .eq('tenant_id', auth.tenantId)
    }

    return extJson({
      ok: true,
      card: {
        categoria: matched.categoria,
        trecho_detectado: trecho.slice(0, 220),
        respostas_sugeridas: respostas.slice(0, 2),
        pergunta_avanco: matched.perguntaAvanco,
        produtos_oficiais: produtoRef,
        contato_contexto: contact ? { nome: contact.nome, empresa: contact.empresa } : null,
      },
    })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
