export interface RoutingMemberCandidate {
  user_id: string;
  nome: string | null;
  cargo?: string | null;
  especialidade?: string | null;
  descricao_atendimento?: string | null;
  palavras_chave?: string[] | null;
  aceita_relotacao?: boolean | null;
  ativo?: boolean | null;
}

export interface RoutingAgentCandidate {
  id: string;
  nome: string;
  tipo?: string | null;
  especialidade?: string | null;
  palavras_chave_roteamento?: string[] | null;
  aceita_relotacao?: boolean | null;
  ativo?: boolean | null;
}

export interface SmartRouteResult {
  targetType: "member" | "agent" | "none";
  targetId: string | null;
  targetName: string | null;
  reason: string | null;
  confidence: number;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsWholePhrase(haystack: string, needle: string): boolean {
  if (!needle || needle.length < 2) return false;
  return (` ${haystack} `).includes(` ${needle} `);
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(" ")
    .filter((token) => token.length >= 3);
}

const STOP_WORDS = new Set([
  "com",
  "para",
  "por",
  "que",
  "uma",
  "uns",
  "das",
  "dos",
  "del",
  "meu",
  "minha",
  "seu",
  "sua",
  "aqui",
  "mais",
  "sobre",
  "quero",
  "preciso",
  "gostaria",
  "falar",
  "procurando",
  "procuro",
  "atendimento",
  "cliente",
  "doutor",
  "doutora",
  "equipe",
  "time",
  "area",
  "setor",
]);

function meaningfulTokens(value: string): string[] {
  return tokenize(value).filter((t) => !STOP_WORDS.has(t));
}

/**
 * Pure multi-tenant smart routing brain.
 * Matches a lead's inbound message ONLY against the provided tenant's own
 * eligible team members and active AI agents.
 */
export function resolveSmartRoute(input: {
  message: string;
  members: RoutingMemberCandidate[];
  agents: RoutingAgentCandidate[];
  currentAgentId?: string | null;
}): SmartRouteResult {
  const normMsg = normalizeText(input.message || "");
  if (!normMsg) {
    return { targetType: "none", targetId: null, targetName: null, reason: null, confidence: 0 };
  }

  let bestScore = 0;
  let best: SmartRouteResult = {
    targetType: "none",
    targetId: null,
    targetName: null,
    reason: null,
    confidence: 0,
  };

  // 1) Evaluate team members (human inbox handoff)
  for (const member of input.members) {
    if (member.ativo === false || member.aceita_relotacao === false) continue;

    let score = 0;
    const reasons: string[] = [];

    const normFullName = normalizeText(member.nome || "");
    if (normFullName && containsWholePhrase(normMsg, normFullName)) {
      score += 100;
      reasons.push(`nome completo "${member.nome}"`);
    } else if (normFullName) {
      const firstName = normFullName.split(" ")[0];
      if (firstName && firstName.length >= 3 && containsWholePhrase(normMsg, firstName)) {
        // Stronger signal if explicitly asking to talk to them
        const directAsk =
          containsWholePhrase(normMsg, `falar com ${firstName}`) ||
          containsWholePhrase(normMsg, `com o ${firstName}`) ||
          containsWholePhrase(normMsg, `com a ${firstName}`) ||
          containsWholePhrase(normMsg, `procurando ${firstName}`) ||
          containsWholePhrase(normMsg, `dr ${firstName}`) ||
          containsWholePhrase(normMsg, `dra ${firstName}`);
        score += directAsk ? 92 : 70;
        reasons.push(`nome "${member.nome}"`);
      }
    }

    const normSpecialty = normalizeText(member.especialidade || "");
    if (normSpecialty) {
      if (containsWholePhrase(normMsg, normSpecialty)) {
        score += 88;
        reasons.push(`especialidade "${member.especialidade}"`);
      } else {
        const specTokens = meaningfulTokens(normSpecialty);
        const hits = specTokens.filter((tok) => containsWholePhrase(normMsg, tok));
        if (hits.length > 0) {
          score += Math.min(60, hits.length * 30);
          reasons.push(`especialidade (${hits.join(", ")})`);
        }
      }
    }

    const normCargo = normalizeText(member.cargo || "");
    if (normCargo && containsWholePhrase(normMsg, normCargo)) {
      score += 62;
      reasons.push(`cargo "${member.cargo}"`);
    }

    for (const rawKw of member.palavras_chave || []) {
      const kw = normalizeText(rawKw);
      if (kw && containsWholePhrase(normMsg, kw)) {
        score += 75;
        reasons.push(`palavra-chave "${rawKw}"`);
      }
    }

    if (score > bestScore && score >= 60) {
      bestScore = score;
      best = {
        targetType: "member",
        targetId: member.user_id,
        targetName: member.nome || "Membro da equipe",
        reason: `Lead direcionado por ${reasons.slice(0, 2).join(" e ")}.`,
        confidence: Math.min(1, Number((score / 100).toFixed(2))),
      };
    }
  }

  // 2) Evaluate specialized AI agents (e.g., SDR vs Suporte)
  for (const agent of input.agents) {
    if (agent.ativo === false || agent.aceita_relotacao === false) continue;
    if (input.currentAgentId && agent.id === input.currentAgentId) continue;

    let score = 0;
    const reasons: string[] = [];

    const normName = normalizeText(agent.nome || "");
    if (normName && containsWholePhrase(normMsg, normName)) {
      score += 65;
      reasons.push(`agente "${agent.nome}"`);
    }

    const normSpec = normalizeText(agent.especialidade || "");
    if (normSpec && containsWholePhrase(normMsg, normSpec)) {
      score += 80;
      reasons.push(`especialidade "${agent.especialidade}"`);
    }

    const normType = normalizeText(agent.tipo || "");
    if (normType === "suporte") {
      const supportHints = ["suporte", "problema", "erro", "bug", "nao funciona", "ajuda tecnica", "cancelar", "reembolso"];
      const matched = supportHints.find((h) => containsWholePhrase(normMsg, h));
      if (matched) {
        score += 68;
        reasons.push(`intenção de suporte ("${matched}")`);
      }
    } else if (normType === "atendimento" || normType === "sdr") {
      const salesHints = ["preco", "valor", "orcamento", "plano", "comprar", "contratar", "demonstracao", "reuniao", "agendar"];
      const matched = salesHints.find((h) => containsWholePhrase(normMsg, h));
      if (matched) {
        score += 55;
        reasons.push(`intenção comercial ("${matched}")`);
      }
    }

    for (const rawKw of agent.palavras_chave_roteamento || []) {
      const kw = normalizeText(rawKw);
      if (kw && containsWholePhrase(normMsg, kw)) {
        score += 78;
        reasons.push(`palavra-chave "${rawKw}"`);
      }
    }

    // Human request with strong confidence beats generic agent keywords
    if (score > bestScore && score >= 65) {
      bestScore = score;
      best = {
        targetType: "agent",
        targetId: agent.id,
        targetName: agent.nome,
        reason: `Conversa transferida para o agente "${agent.nome}" por ${reasons.slice(0, 2).join(" e ")}.`,
        confidence: Math.min(1, Number((score / 100).toFixed(2))),
      };
    }
  }

  return best;
}
