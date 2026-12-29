import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type NotificationCategory =
  | "inbox"
  | "emails"
  | "agenda"
  | "activities"
  | "followup"
  | "ofertas"
  | "associados"
  | "relatorios";

export interface UnifiedNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  description: string;
  href: string;
  severity: "info" | "success" | "warning" | "danger";
  createdAt: string;
  read: boolean;
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark_all_read") }),
  z.object({ action: z.literal("mark_read"), id: z.string().min(1).max(200) }),
]);

export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:notifications:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const [{ data: tenant }, { data: profile }] = await Promise.all([
    admin
      .from("tenants")
      .select("id")
      .eq("organization_id", auth.ctx.organizationId)
      .order("criado_em", { ascending: true })
      .limit(1)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("ui_preferences")
      .eq("id", auth.ctx.userId)
      .maybeSingle(),
  ]);

  if (!tenant?.id) {
    return NextResponse.json({
      notifications: [],
      unreadCount: 0,
      countsByCategory: {},
    });
  }

  const tenantId = tenant.id;
  const prefs =
    (profile?.ui_preferences && typeof profile.ui_preferences === "object"
      ? (profile.ui_preferences as Record<string, unknown>)
      : {}) || {};
  const lastReadAtRaw =
    typeof prefs.notifications_last_read_at === "string" ? prefs.notifications_last_read_at : null;
  const lastReadMs = lastReadAtRaw ? new Date(lastReadAtRaw).getTime() : 0;
  const readIds = new Set<string>(
    Array.isArray(prefs.read_notification_ids)
      ? prefs.read_notification_ids.filter((v): v is string => typeof v === "string")
      : []
  );

  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();
  const in48HoursIso = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  const [
    inboxRes,
    emailsRes,
    agendaRes,
    activitiesRes,
    followUpRes,
    offersRes,
    affProfileRes,
    weeklyLeadsRes,
    weeklyMsgsRes,
    weeklyApptsRes,
  ] = await Promise.all([
    // 1. Inbox inbound messages
    admin
      .from("messages")
      .select("id, contact_id, conteudo, tipo, criado_em, contacts(nome, telefone)")
      .eq("tenant_id", tenantId)
      .eq("direcao", "in")
      .gte("criado_em", sevenDaysAgoIso)
      .order("criado_em", { ascending: false })
      .limit(15),
    // 1b. Inbound emails
    admin
      .from("email_messages")
      .select("id, thread_id, from_email, subject, created_at")
      .eq("tenant_id", tenantId)
      .eq("direction", "inbound")
      .gte("created_at", sevenDaysAgoIso)
      .order("created_at", { ascending: false })
      .limit(15),
    // 2. Agenda upcoming meetings
    admin
      .from("appointments")
      .select("id, titulo, inicio, status, origem, contacts(nome)")
      .eq("tenant_id", tenantId)
      .neq("status", "cancelado")
      .gte("inicio", nowIso)
      .lte("inicio", in48HoursIso)
      .order("inicio", { ascending: true })
      .limit(10),
    // 3. Activities (AI handoffs)
    admin
      .from("activities")
      .select("id, title, description, transbordo_tipo, completed, created_at")
      .eq("tenant_id", tenantId)
      .eq("completed", false)
      .order("created_at", { ascending: false })
      .limit(15),
    // 4. FollowUp queue (sent or failed)
    admin
      .from("follow_up_queue")
      .select("id, status, erro, enviado_em, agendado_para, contacts(nome), follow_up_rules(nome)")
      .eq("tenant_id", tenantId)
      .in("status", ["enviado", "falha"])
      .order("agendado_para", { ascending: false })
      .limit(12),
    // 5. Offers / Traffic & Funnel
    admin
      .from("offer_sessions")
      .select("id, lead_nome, lead_email, lead_telefone, utm_campaign, converted_at, max_stage_ordem, last_seen_at")
      .eq("tenant_id", tenantId)
      .gte("last_seen_at", sevenDaysAgoIso)
      .order("last_seen_at", { ascending: false })
      .limit(20),
    // 6. Affiliates profile for user/tenant
    admin
      .from("affiliate_profiles")
      .select("id")
      .or(`user_id.eq.${auth.ctx.userId},tenant_id.eq.${tenantId}`)
      .limit(1)
      .maybeSingle(),
    // 7. Weekly Report availability counters
    admin
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .gte("criado_em", sevenDaysAgoIso),
    admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .gte("criado_em", sevenDaysAgoIso),
    admin
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .gte("inicio", sevenDaysAgoIso),
  ]);

  const isItemRead = (id: string, createdAt: string) => {
    if (readIds.has(id)) return true;
    const ms = new Date(createdAt).getTime();
    return Boolean(lastReadMs > 0 && Number.isFinite(ms) && ms <= lastReadMs);
  };

  const notifications: UnifiedNotification[] = [];

  for (const m of (inboxRes.data || []) as Array<Record<string, unknown>>) {
    const contact = m.contacts as { nome?: string | null; telefone?: string | null } | null;
    const sender = contact?.nome || contact?.telefone || "Lead";
    const id = `inbox:${String(m.id)}`;
    const createdAt = String(m.criado_em || nowIso);
    const preview =
      String(m.conteudo || "").trim().slice(0, 120) ||
      (m.tipo === "audio" ? "Áudio recebido" : m.tipo === "imagem" ? "Imagem recebida" : "Nova mensagem");
    notifications.push({
      id,
      category: "inbox",
      title: `Mensagem de ${sender}`,
      description: preview,
      href: m.contact_id ? `/inbox?contato=${String(m.contact_id)}` : "/inbox",
      severity: "info",
      createdAt,
      read: isItemRead(id, createdAt),
    });
  }

  for (const a of (agendaRes.data || []) as Array<Record<string, unknown>>) {
    const contact = a.contacts as { nome?: string | null } | null;
    const id = `agenda:${String(a.id)}`;
    const startIso = String(a.inicio || nowIso);
    const startFormatted = new Date(startIso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    });
    notifications.push({
      id,
      category: "agenda",
      title: `Reunião próxima: ${String(a.titulo || "Agendamento")}`,
      description: `${startFormatted}${contact?.nome ? ` com ${contact.nome}` : ""}${
        a.origem === "ia" ? " (agendada pela IA)" : ""
      }`,
      href: "/agenda",
      severity: "info",
      createdAt: startIso,
      read: isItemRead(id, startIso),
    });
  }

  for (const act of (activitiesRes.data || []) as Array<Record<string, unknown>>) {
    const id = `activities:${String(act.id)}`;
    const createdAt = String(act.created_at || nowIso);
    const isUnknown = act.transbordo_tipo === "nao_soube_responder";
    notifications.push({
      id,
      category: "activities",
      title: String(act.title || (isUnknown ? "IA não soube responder" : "IA pediu ajuda humana")),
      description: String(
        act.description || "Abra Activities para assumir este atendimento."
      ).slice(0, 140),
      href: "/activities",
      severity: isUnknown ? "warning" : "danger",
      createdAt,
      read: isItemRead(id, createdAt),
    });
  }

  for (const f of (followUpRes.data || []) as Array<Record<string, unknown>>) {
    const contact = f.contacts as { nome?: string | null } | null;
    const rule = f.follow_up_rules as { nome?: string | null } | null;
    const id = `followup:${String(f.id)}:${String(f.status)}`;
    const createdAt = String(f.enviado_em || f.agendado_para || nowIso);
    const isFailed = f.status === "falha";
    notifications.push({
      id,
      category: "followup",
      title: isFailed
        ? `Falha no FollowUp para ${contact?.nome || "Lead"}`
        : `FollowUp enviado para ${contact?.nome || "Lead"}`,
      description: isFailed
        ? String(f.erro || "Verifique sua conexão WhatsApp na página FollowUp.")
        : `Regra: ${rule?.nome || "Cadência automática"}`,
      href: "/followup",
      severity: isFailed ? "danger" : "success",
      createdAt,
      read: isItemRead(id, createdAt),
    });
  }

  for (const o of (offersRes.data || []) as Array<Record<string, unknown>>) {
    const isConv = Boolean(o.converted_at);
    const hasLead = Boolean(o.lead_telefone || o.lead_email || o.lead_nome);
    if (!isConv && !hasLead && Number(o.max_stage_ordem || 0) < 2) continue;
    const id = `ofertas:${String(o.id)}:${isConv ? "conv" : "lead"}`;
    const createdAt = String(o.converted_at || o.last_seen_at || nowIso);
    notifications.push({
      id,
      category: "ofertas",
      title: isConv
        ? `Conversão no funil: ${String(o.lead_nome || o.lead_email || "Visitante")}`
        : `Lead avançou no funil: ${String(o.lead_nome || o.lead_telefone || o.lead_email || "Visitante")}`,
      description: o.utm_campaign
        ? `Campanha: ${String(o.utm_campaign)}`
        : "Clique para inspecionar a jornada em Tráfego & Funil.",
      href: "/trafego-funil",
      severity: isConv ? "success" : "info",
      createdAt,
      read: isItemRead(id, createdAt),
    });
  }

  if (affProfileRes.data?.id) {
    const affId = String(affProfileRes.data.id);
    const [{ data: comms }, { data: payouts }] = await Promise.all([
      admin
        .from("affiliate_commissions")
        .select("id, commission_cents, tier, status, created_at")
        .eq("affiliate_id", affId)
        .order("created_at", { ascending: false })
        .limit(8),
      admin
        .from("affiliate_payout_requests")
        .select("id, amount_cents, status, updated_at, created_at")
        .eq("affiliate_id", affId)
        .order("updated_at", { ascending: false })
        .limit(6),
    ]);

    for (const c of (comms || []) as Array<Record<string, unknown>>) {
      const id = `associados:comm:${String(c.id)}`;
      const createdAt = String(c.created_at || nowIso);
      const amount = (Number(c.commission_cents || 0) / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      });
      notifications.push({
        id,
        category: "associados",
        title: `Nova comissão de associado: ${amount}`,
        description: `Indicação nível ${Number(c.tier || 1)} · Status: ${String(c.status || "pendente")}`,
        href: "/associados",
        severity: "success",
        createdAt,
        read: isItemRead(id, createdAt),
      });
    }

    for (const p of (payouts || []) as Array<Record<string, unknown>>) {
      const id = `associados:payout:${String(p.id)}:${String(p.status)}`;
      const createdAt = String(p.updated_at || p.created_at || nowIso);
      const amount = (Number(p.amount_cents || 0) / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      });
      notifications.push({
        id,
        category: "associados",
        title: `Saque via PIX (${String(p.status || "pendente")}): ${amount}`,
        description: "Confira detalhes e comprovante na sua área de Associados.",
        href: "/associados",
        severity: p.status === "paid" || p.status === "pago" ? "success" : "info",
        createdAt,
        read: isItemRead(id, createdAt),
      });
    }
  }

  const weeklyLeads = weeklyLeadsRes.count || 0;
  const weeklyMsgs = weeklyMsgsRes.count || 0;
  const weeklyAppts = weeklyApptsRes.count || 0;
  if (weeklyLeads > 0 || weeklyMsgs > 0 || weeklyAppts > 0) {
    const monday = new Date();
    const diff = (monday.getDay() + 6) % 7;
    monday.setDate(monday.getDate() - diff);
    monday.setHours(8, 0, 0, 0);
    const weekKey = monday.toISOString().slice(0, 10);
    const id = `relatorios:weekly:${weekKey}`;
    notifications.push({
      id,
      category: "relatorios",
      title: "Relatório semanal de desempenho disponível",
      description: `Últimos 7 dias: ${weeklyLeads} lead(s), ${weeklyMsgs} mensagem(ns) e ${weeklyAppts} reunião(ões).`,
      href: "/relatorios?tab=semanal",
      severity: "info",
      createdAt: monday.toISOString(),
      read: isItemRead(id, monday.toISOString()),
    });
  }

  for (const em of (emailsRes.data || []) as Array<Record<string, unknown>>) {
    const id = `emails:${String(em.id)}`;
    const createdAt = String(em.created_at || nowIso);
    const fromEmail = String(em.from_email || "Remetente");
    const subject = String(em.subject || "Novo e-mail recebido").trim();
    notifications.push({
      id,
      category: "emails",
      title: `Novo e-mail de ${fromEmail}`,
      description: subject.slice(0, 140),
      href: "/emails",
      severity: "info",
      createdAt,
      read: isItemRead(id, createdAt),
    });
  }

  notifications.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const countsByCategory: Record<NotificationCategory, number> = {
    inbox: 0,
    emails: 0,
    agenda: 0,
    activities: 0,
    followup: 0,
    ofertas: 0,
    associados: 0,
    relatorios: 0,
  };
  let unreadCount = 0;
  for (const n of notifications) {
    countsByCategory[n.category] += 1;
    if (!n.read) unreadCount += 1;
  }

  return NextResponse.json({
    notifications: notifications.slice(0, 80),
    unreadCount,
    countsByCategory,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:notifications:read");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const { data: profile } = await admin
    .from("profiles")
    .select("ui_preferences")
    .eq("id", auth.ctx.userId)
    .maybeSingle();

  const currentPrefs =
    (profile?.ui_preferences && typeof profile.ui_preferences === "object"
      ? (profile.ui_preferences as Record<string, unknown>)
      : {}) || {};

  const nextPrefs = { ...currentPrefs };
  if (parsed.data.action === "mark_all_read") {
    nextPrefs.notifications_last_read_at = new Date().toISOString();
    nextPrefs.read_notification_ids = [];
  } else {
    const existing = Array.isArray(currentPrefs.read_notification_ids)
      ? currentPrefs.read_notification_ids.filter((v): v is string => typeof v === "string")
      : [];
    const nextIds = Array.from(new Set([...existing, parsed.data.id])).slice(-150);
    nextPrefs.read_notification_ids = nextIds;
  }

  const { error } = await admin
    .from("profiles")
    .update({ ui_preferences: nextPrefs })
    .eq("id", auth.ctx.userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
