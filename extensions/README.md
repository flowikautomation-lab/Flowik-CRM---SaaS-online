# Extensões do Chrome — Flowik CRM (Manifest V3)

Duas extensões oficiais independentes, em TypeScript + Vite, sem nenhuma chave secreta embutida:

- `extensions/meet-assistant/` — **Assistente de Reuniões (Google Meet)**
- `extensions/maps-leads/` — **Captação de Leads (Google Maps)**
- `extensions/shared/` — autenticação por código de pareamento, cliente de API, UI de termos e estilos compartilhados.

## Instalação em modo desenvolvedor

1. Gere o pacote `dist/`:
   - `cd extensions/meet-assistant && npx vite build`
   - `cd extensions/maps-leads && npx vite build`
2. Abra `chrome://extensions` no Google Chrome.
3. Ative **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e selecione:
   - `extensions/meet-assistant/dist`
   - `extensions/maps-leads/dist`
5. No Flowik CRM, vá em **Integrações**, clique em **Conectar** no card da extensão, copie o código de 8 caracteres (válido por 10 min) e cole no Side Panel.

## Checklist para publicação na Chrome Web Store

- [ ] Revisão jurídica concluída das duas minutas (`REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO`).
- [ ] Ícones oficiais PNG 16×16, 48×48 e 128×128 adicionados em `public/icons/`.
- [ ] Política de privacidade pública acessível em `https://flowik.online/privacidade-extensoes`.
- [ ] Justificativa detalhada para `tabCapture`, `offscreen` e `sidePanel` na ficha da loja.
- [ ] Configurar URLs finais em `CHROME_STORE_MEET_URL` e `CHROME_STORE_MAPS_URL`.
