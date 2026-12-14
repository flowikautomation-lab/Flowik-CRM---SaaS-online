# FLOWIK CRM — Testing & QA Guide

## Automated Test Suite (Vitest)

Run unit and security tests:

```bash
npm test
```

Covered suites:
- `tests/subscription-state.test.ts`: Subscription state machine, access gating, role permissions, Stripe status mapping.
- `tests/i18n.test.ts`: 100% dictionary key parity (`en`, `es`, `pt-BR`), locale normalization, currency formatting without invented prices.
- `tests/stripe-webhook-security.test.ts`: Stripe webhook signature verification and rejection of tampered signatures, plan slug validation.

## Stripe Test Mode Verification

Use the Stripe CLI to forward webhook events locally:

```bash
stripe listen --forward-to http://localhost:3000/api/webhooks/stripe
stripe trigger checkout.session.completed
stripe trigger invoice.payment_failed
stripe trigger customer.subscription.deleted
```
