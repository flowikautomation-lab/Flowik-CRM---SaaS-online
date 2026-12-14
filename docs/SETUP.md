# FLOWIK CRM — Setup Guide

## 1. Environment Variables

Copy `.env.example` to `.env.local` and configure:
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose to the browser)
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_STARTER_MONTHLY`, `STRIPE_PRICE_PROFESSIONAL_MONTHLY`, `STRIPE_PRICE_BUSINESS_MONTHLY`

## 2. Supabase Setup

1. Link your Supabase project:
   ```bash
   supabase link --project-ref <your-project-ref>
   ```
2. Push PostgreSQL migrations and RLS policies:
   ```bash
   supabase db push
   ```
3. Seed the configurable plan catalog (`starter`, `professional`, `business`):
   ```bash
   psql "$SUPABASE_DB_URL" -f supabase/seed.sql
   ```
4. Enable **Google OAuth** in Supabase Dashboard → Authentication → Providers → Google, and add your callback URL:
   - Local: `http://localhost:3000/auth/callback`
   - Production: `https://app.flowik.com/auth/callback`

## 3. Stripe Setup (Monthly Recurring Only)

1. In Stripe Dashboard (Test Mode first), create 3 recurring monthly products/prices:
   - **FLOWIK CRM Starter** (monthly)
   - **FLOWIK CRM Professional** (monthly)
   - **FLOWIK CRM Business** (monthly)
2. Update `public.plans` with your real `stripe_product_id`, `stripe_price_id`, `currency`, and `monthly_price`:
   ```sql
   update public.plans
   set stripe_product_id = 'prod_...',
       stripe_price_id = 'price_...',
       monthly_price = <your_price>
   where slug = 'professional';
   ```
3. Configure the **Stripe Customer Portal** in Stripe Dashboard → Settings → Billing → Customer Portal.
4. Configure Webhook endpoint pointing to `/api/webhooks/stripe` (or your `stripe-webhook` Edge Function) for:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
