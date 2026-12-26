const GREETING_WINDOW_MS = 6 * 60 * 60 * 1000;

const GREET_HEAD_RE =
  /^(?:bom\s+dia|boa\s+tarde|boa\s+noite|ol[aá]|oi+|e\s+a[ií]|eai)/i;

const NAME_AFTER_GREET_RE =
  /^(?:,\s*|\s+)([A-ZÀ-Ý][a-zà-ÿ]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ]+)?)(?=[!,.?…])/;

const NON_NAME_WORDS = new Set([
  "claro",
  "sim",
  "não",
  "nao",
  "temos",
  "posso",
  "segue",
  "perfeito",
  "ótimo",
  "otimo",
  "combinado",
  "entendi",
  "tudo",
  "obrigado",
  "obrigada",
  "aqui",
  "vou",
  "estou",
  "somos",
  "nossa",
  "nosso",
]);

const FOLLOWUP_HOW_ARE_YOU_RE =
  /^(?:tudo\s+(?:bem|bom|certo|ótimo|otimo)|como\s+(?:vai|voc[eê]\s+est[aá]|est[aá]))(?:\s+com\s+voc[eê])?(?:\s*[!.,?…]+|\s+|$)/i;

export interface RecentMessageLike {
  direcao?: string | null;
  remetente?: string | null;
  conteudo?: string | null;
  enviada_em?: string | null;
  criado_em?: string | null;
}

/**
 * Returns true if the assistant or a human agent has already replied in this
 * conversation within the last 6 hours.
 */
export function hasRecentGreetingOrReply(
  messages: RecentMessageLike[],
  nowMs: number = Date.now()
): boolean {
  for (const msg of messages) {
    if (msg.direcao !== "out") continue;
    const rawTs = msg.enviada_em || msg.criado_em;
    if (rawTs) {
      const ts = new Date(rawTs).getTime();
      if (!Number.isNaN(ts) && nowMs - ts > GREETING_WINDOW_MS) {
        continue;
      }
    }
    if (String(msg.conteudo || "").trim().length > 0) {
      return true;
    }
  }
  return false;
}

/**
 * Removes a redundant leading greeting (e.g. "Boa noite, Mateus! ") when the
 * conversation already has a recent reply, keeping at least the substantive body.
 */
export function stripDuplicateGreeting(
  reply: string,
  alreadyGreetedRecently: boolean
): string {
  const trimmed = String(reply || "").trim();
  if (!alreadyGreetedRecently || !trimmed) return trimmed;

  const stripBlock = (block: string): string => {
    let out = block.trim();
    let strippedAny = false;

    for (let step = 0; step < 3; step++) {
      const gm = out.match(GREET_HEAD_RE);
      if (!gm) break;
      strippedAny = true;
      out = out.slice(gm[0].length);
      const nm = out.match(NAME_AFTER_GREET_RE);
      if (nm && !NON_NAME_WORDS.has(nm[1].split(/\s+/)[0].toLowerCase())) {
        out = out.slice(nm[0].length);
      }
      out = out.replace(/^[,;:!?.…\s]+/, "");
    }

    if (!strippedAny) {
      const hm = out.match(FOLLOWUP_HOW_ARE_YOU_RE);
      if (!hm) return out.trim();
      out = out.slice(hm[0].length).replace(/^[,;:!?.…\s]+/, "");
    } else {
      for (let step = 0; step < 2; step++) {
        const hm = out.match(FOLLOWUP_HOW_ARE_YOU_RE);
        if (!hm) break;
        out = out.slice(hm[0].length).replace(/^[,;:!?.…\s]+/, "");
      }
    }

    return out.trim();
  };

  const paragraphs = trimmed.split(/\n\s*\n/);
  const firstCleaned = stripBlock(paragraphs[0] || "");

  if (firstCleaned.length > 0) {
    const capitalized =
      firstCleaned.charAt(0).toUpperCase() + firstCleaned.slice(1);
    return [capitalized, ...paragraphs.slice(1)].join("\n\n").trim();
  }

  const remaining = paragraphs.slice(1).map((p) => p.trim()).filter(Boolean);
  if (remaining.length > 0) {
    const nextFirst = remaining[0];
    remaining[0] = nextFirst.charAt(0).toUpperCase() + nextFirst.slice(1);
    return remaining.join("\n\n").trim();
  }

  return trimmed;
}
