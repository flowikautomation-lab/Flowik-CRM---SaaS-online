# FLOWIK CRM — Deployment Guide

## 1. Supabase Edge Functions & Secrets

Set Edge Function secrets via Supabase CLI (never commit secrets):

```bash
supabase secrets set \
  STRIPE_SECRET_KEY=sk_live_... \
  STRIPE_WEBHOOK_SECRET=whsec_... \
  APP_URL=https://app.flowik.com \
  EMAIL_PROVIDER_API_KEY=re_... \
  EMAIL_FROM_ADDRESS=noreply@flowik.com
```

Deploy all Edge Functions:

```bash
supabase functions deploy get-plan-catalog --no-verify-jwt
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy create-organization
supabase functions deploy create-checkout-session
supabase functions deploy create-customer-portal
supabase functions deploy get-subscription
supabase functions deploy verify-access
supabase functions deploy complete-onboarding
```

> Note: `stripe-webhook` uses `--no-verify-jwt` because Stripe calls it directly and authenticity is enforced via cryptographic `stripe-signature` verification on the raw request body.

## 2. Vercel Deployment

1. Connect the repository to Vercel.
2. Add all environment variables from `.env.example` in Vercel Project Settings (Production & Preview).
3. Attach custom domains:
   - `crm.flowik.com`
   - `app.flowik.com`
4. Verify `NEXT_PUBLIC_MARKETING_URL=https://crm.flowik.com` and `NEXT_PUBLIC_APP_URL=https://app.flowik.com`.
