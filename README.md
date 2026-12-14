# FLOWIK CRM

AI-powered SaaS CRM for lead qualification, sales pipeline management, and intelligent revenue automation by **FLOWIK**.

## Architecture Overview

- **Frontend & Application**: Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide Icons
- **Backend & Database**: Supabase (PostgreSQL, Row Level Security, Supabase Auth with Google OAuth, Supabase Edge Functions)
- **Billing & Subscriptions**: Stripe Checkout (monthly recurring subscription mode), Stripe Customer Portal, Stripe Webhooks (idempotent)
- **Internationalization**: English (`en`, default), Spanish (`es`), Portuguese Brazil (`pt-BR`)

## Domain Structure

- `crm.flowik.com`: Public marketing landing page, `/pricing`, `/features`, `/privacy`, `/terms`
- `app.flowik.com`: `/login`, `/register`, `/onboarding`, `/dashboard`, `/leads`, `/pipeline`, `/activities`, `/billing`, `/settings`

## Documentation

- [Setup Guide](docs/SETUP.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Testing & QA Guide](docs/TESTING.md)
- Environment Template: `.env.example`

## Local Development

```bash
cp .env.example .env.local
npm install
npm run dev
```

## Verification

```bash
npm test
npm run typecheck
npm run build
```
