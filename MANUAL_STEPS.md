# MANUAL_STEPS.md — Segurança, Operação e Validação E2E do WAHA (Flowik CRM)

Guia passo a passo para proteger a infraestrutura WAHA (`waha.flowik.online` em produção; `waha.189-11-190-147.sslip.io` em teste), manter backup e monitoramento na VPS KVM1 e concluir o teste ponta a ponta com um número real dedicado.

> **Importante:** nunca faça commit de chaves reais, tokens do Cloudflare Access, senhas ou backups. Mantenha todos os segredos apenas em variáveis de ambiente do servidor (Vercel / VPS / gerenciador de segredos).

---

## 1. Proteger `waha.flowik.online` com Cloudflare Tunnel + Cloudflare Access (Service Token)

Objetivo: garantir que **apenas o servidor do Flowik CRM** consiga alcançar a API do WAHA (nenhum navegador ou IP externo).

1. **Instalar e autenticar `cloudflared` na VPS KVM1:**
   ```bash
   curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
   echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" | sudo tee /etc/apt/sources.list.d/cloudflared.list
   sudo apt update && sudo apt install -y cloudflared
   cloudflared tunnel login
   cloudflared tunnel create flowik-waha
   ```
2. **Configurar o túnel apontando somente para `127.0.0.1:3000`** (`/etc/cloudflared/config.yml`):
   ```yaml
   tunnel: <TUNNEL_ID>
   credentials-file: /root/.cloudflared/<TUNNEL_ID>.json

   ingress:
     - hostname: waha.flowik.online
       service: http://127.0.0.1:3000
     - service: http_status:404
   ```
   ```bash
   cloudflared tunnel route dns flowik-waha waha.flowik.online
   sudo cloudflared service install
   sudo systemctl enable --now cloudflared
   ```
3. **Criar Service Token no Cloudflare Zero Trust:**
   - Acesse **Zero Trust → Access → Service Auth → Service Tokens → Create Service Token**.
   - Nome: `flowik-crm-server-waha`.
   - Copie imediatamente `CF-Access-Client-Id` e `CF-Access-Client-Secret` para as env vars do servidor Next.js (`CF_ACCESS_CLIENT_ID` e `CF_ACCESS_CLIENT_SECRET`).
4. **Criar Application Policy no Cloudflare Access:**
   - **Zero Trust → Access → Applications → Add an application → Self-hosted**.
   - Hostname: `waha.flowik.online`.
   - Policy: **Action = `Service Auth`**, **Include → Service Token → `flowik-crm-server-waha`**.
   - (Opcional: mantenha uma política separada de *Bypass* apenas se precisar do `GET /ping` para um monitor externo sem token — preferencialmente use o monitor local na própria VPS.)
5. **TLS estrito:** em **SSL/TLS → Overview**, selecione **Full (strict)** e ative **Always Use HTTPS**.

---

## 2. Endurecimento do container WAHA (`docker-compose.yml`)

Exemplo seguro para VPS KVM1 (porta exposta **somente em loopback** `127.0.0.1:3000`):

```yaml
services:
  waha:
    image: devlikeapro/waha-plus:latest # WAHA Plus é necessário para múltiplas sessões (ws_<uuid>)
    container_name: flowik-waha
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      - WHATSAPP_DEFAULT_ENGINE=NOWEB
      - WAHA_API_KEY=<GERAR_32_BYTES_ALEATORIOS_EM_HEX>
      - WAHA_DASHBOARD_ENABLED=false
      - WHATSAPP_SWAGGER_ENABLED=false
      - WAHA_LOG_LEVEL=warn
      - WAHA_RESTART_ALL_SESSIONS=true
      - WHATSAPP_HOOK_EVENTS=message,session.status
    volumes:
      - waha_sessions:/app/.sessions
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://127.0.0.1:3000/ping"]
      interval: 30s
      timeout: 5s
      retries: 3

volumes:
  waha_sessions:
```

> **Capacidade da VPS KVM1:** comece com `MAX_WAHA_SESSIONS=10` no servidor Next.js e monitore RAM/CPU antes de aumentar. Para gerar `WAHA_API_KEY` e `WAHA_WEBHOOK_HMAC_SECRET`:
> ```bash
> openssl rand -hex 32
> ```

- **Desabilite Dashboard e Swagger em produção:** `WAHA_DASHBOARD_ENABLED=false` e `WHATSAPP_SWAGGER_ENABLED=false`. Se algum diagnóstico exigir Dashboard em teste, habilite apenas temporariamente com senha forte e proteja atrás do Cloudflare Access.

---

## 3. Firewall da VPS (`ufw`) e SSH

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw deny 3000/tcp
sudo ufw enable
sudo ufw status verbose
```

- Garanta que `PasswordAuthentication no` está ativo em `/etc/ssh/sshd_config` (login SSH apenas por chave).
- Como o Cloudflare Tunnel faz conexão de saída (`443` outbound), nenhuma porta HTTP/HTTPS/3000 precisa ficar aberta publicamente na VPS.

---

## 4. Backup criptografado dos volumes de sessão e restauração

1. **Script diário `/usr/local/bin/backup-waha-sessions.sh`** (`chmod 700`):
   ```bash
   #!/usr/bin/env bash
   set -euo pipefail

   BACKUP_DIR="/var/backups/waha"
   PASSPHRASE_FILE="/root/.secrets/waha_backup_key"
   STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
   OUT="${BACKUP_DIR}/waha-sessions-${STAMP}.tar.gz.enc"

   mkdir -p "${BACKUP_DIR}"
   chmod 700 "${BACKUP_DIR}"

   VOLUME_PATH="$(docker volume inspect waha_sessions --format '{{ .Mountpoint }}')"
   tar -czf - -C "${VOLUME_PATH}" . \
     | openssl enc -aes-256-cbc -pbkdf2 -salt -pass "file:${PASSPHRASE_FILE}" -out "${OUT}"

   chmod 600 "${OUT}"
   find "${BACKUP_DIR}" -name 'waha-sessions-*.tar.gz.enc' -mtime +14 -delete
   ```
   *(Envie o arquivo `.enc` para armazenamento off-host como Cloudflare R2 ou S3 com `rclone copy` / `aws s3 cp`.)*
2. **Cron diário (03:15 UTC):**
   ```cron
   15 3 * * * /usr/local/bin/backup-waha-sessions.sh >> /var/log/waha-backup.log 2>&1
   ```
3. **Teste de restauração (trimestral):**
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -pass "file:/root/.secrets/waha_backup_key" \
     -in waha-sessions-<STAMP>.tar.gz.enc | tar -tzf - | head
   ```
   Para restaurar em incidente: pare o container (`docker stop flowik-waha`), extraia no volume limpo `waha_sessions` e suba novamente (`docker start flowik-waha`).

---

## 5. Monitor de saúde, reconexão automática e alertas

1. **Script `/usr/local/bin/monitor-waha.sh`** (executado a cada 2 min via `cron` ou `systemd` timer):
   - Verifica `GET http://127.0.0.1:3000/ping`.
   - Consulta `GET http://127.0.0.1:3000/api/sessions` usando `WAHA_API_KEY` lido de `/root/.secrets/waha.env`.
   - Se alguma sessão estiver em `FAILED`, tenta `POST /api/sessions/<nome>/restart` (ou `start`) com backoff e envia alerta para `N8N_ALERT_WEBHOOK_URL` (HMAC `x-flowik-signature`) se persistir.
   - Se `/ping` falhar 2 vezes consecutivas, dispara alerta crítico para o n8n / equipe Flowik (e-mail/Slack/WhatsApp interno).
2. **Métricas e alertas já integrados no app (`public.security_events`):**
   - `whatsapp_session_created` / `whatsapp_session_reused`
   - `whatsapp_qr_generated` / `whatsapp_qr_expired` (sem bytes do QR ou nome da sessão)
   - `whatsapp_session_connected` (inclui `timeToConnectMs` para tempo médio e p95)
   - `whatsapp_session_failed` (`critical` → dispara `dispatchSecurityAlert`)
   - `whatsapp_session_disconnected` (`critical` + `unexpectedDrop: true` se caiu enquanto estava `connected`)
   - `waha_webhook_failure_spike` (`critical` ao atingir `WAHA_WEBHOOK_ALERT_THRESHOLD`, padrão `5` falhas em 5 min)
   - Agregador pronto em `src/lib/whatsapp/observability.ts` (`computeWhatsAppMetrics`).

---

## 6. Variáveis de ambiente (servidor) e teste ponta a ponta com número real

### Variáveis server-only (Vercel / Next.js — NUNCA prefixe com `NEXT_PUBLIC_`)

| Variável | Teste (`.env.local`) | Produção (Vercel) |
|---|---|---|
| `WAHA_MODE` | `live` | `live` |
| `WAHA_BASE_URL` | `https://waha.189-11-190-147.sslip.io` | `https://waha.flowik.online` |
| `WAHA_API_KEY` | `<chave_de_teste>` | `<chave_de_producao>` |
| `WAHA_WEBHOOK_HMAC_SECRET` | `<segredo_hmac_teste>` | `<segredo_hmac_prod>` |
| `MAX_WAHA_SESSIONS` | `5` | `10` |
| `WAHA_WEBHOOK_ALERT_THRESHOLD` | `5` | `5` |
| `CF_ACCESS_CLIENT_ID` | *(opcional se teste não usar CF Access)* | `<service_token_id>` |
| `CF_ACCESS_CLIENT_SECRET` | *(opcional se teste não usar CF Access)* | `<service_token_secret>` |
| `N8N_WAHA_INBOUND_WEBHOOK_URL` | `<url_webhook_n8n_teste>` | `<url_webhook_n8n_prod>` |
| `N8N_ALERT_WEBHOOK_URL` | `<url_alerta_n8n_teste>` | `<url_alerta_n8n_prod>` |

### Validação de postura externa (sem chave)
```powershell
node scripts/verify-waha-security.mjs https://waha.189-11-190-147.sslip.io
node scripts/verify-waha-security.mjs https://waha.flowik.online
```

### Roteiro de teste E2E com um número real dedicado de teste
1. Configure as variáveis de teste no `.env.local` e execute:
   ```powershell
   node scripts/verify-waha-live.mjs
   ```
   Confirme que o script imprime a versão/engine/tier, cria sessão temporária, valida bytes PNG do QR, consulta status e executa `logout -> stop -> delete` verificando `404` ao final.
2. Suba o ambiente de desenvolvimento (`npm run dev`), acesse `/crm/integracoes` como **Owner/Admin** e clique em **Conectar** no card **WhatsApp**.
3. Confirme que:
   - Nenhum campo de URL/sessão/API Key/webhook aparece;
   - A caixa de ciência do risco começa desmarcada e **Gerar QR code** inicia desabilitado;
   - Ao marcar e clicar em **Gerar QR code**, aparece o skeleton `288×288` seguido do QR nítido `256×256` em moldura branca com contador `Atualizando em 20 s`.
4. Escaneie o QR com o celular de teste (**WhatsApp → Configurações → Aparelhos conectados → Conectar um aparelho**).
5. Confirme a transição automática (via Realtime / webhook HMAC) para **Conectando...** e depois **WhatsApp conectado** com o número mascarado (`+55 ** *****-XXXX`) e data.
6. Envie uma mensagem do celular para o número conectado e confirme o recebimento no Inbox / n8n.
7. Clique em **Testar conexão** (retorna `Conexão ativa e funcionando.`), depois em **Desconectar → Confirmar desconexão** e valide que a sessão foi removida no servidor WAHA e registrada em `security_events`.
