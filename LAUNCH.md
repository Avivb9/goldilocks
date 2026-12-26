# Goldilocks launch checklist

The code for accounts, billing, legal pages and the paid feature is in place. These are the steps that need your accounts, money or signature. Do them in order.

## 1. Server settings on Vercel

| Variable | What it does | Status |
|---|---|---|
| `SAAS_SERVER_SECRET` | Lets the server meter usage and update billing in Supabase. | Set (production and preview) |
| `ANTHROPIC_API_KEY` | Turns on the two AI features (section 5). They also need database step 2. | Not set yet |
| `MODEL_MONTHLY_LIMIT_USD` | The most all AI features together may cost in a month. | Optional; 20 without it |
| `PLAN_READER_MODEL` | Which model reads pricing pages (section 5). | Optional; `claude-opus-5-6` without it |
| `STRIPE_SECRET_KEY` | Checkout and the billing portal. | Not set yet (step 3) |
| `STRIPE_WEBHOOK_SECRET` | Verifies Stripe’s calls to `/api/billing/webhook`. | Not set yet (step 3) |
| `PUBLIC_URL` | Your real domain, e.g. `https://goldilocks.com`. Used for Stripe return links. Optional; falls back to the request’s host. | Optional |

`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` default to the shared project and do not need setting.

Redeploy after changing variables.

## 2. Supabase sign-in emails (you)

Accounts live in the shared Supabase project **event-companion** (schema `saas`).

1. Authentication → URL Configuration → **Redirect URLs**: add `https://<your Goldilocks domain>/auth/callback`, plus a wildcard for your Vercel preview URLs (for example `https://<project>-*.vercel.app/auth/callback`) if you test sign-in on previews.
2. Authentication → SMTP Settings: **turn on custom SMTP** (Resend, Postmark or similar). Supabase’s built-in sender only allows a few emails an hour and is not meant for customers.
3. Authentication → Email Templates: the project is shared by four apps, so keep the confirm and reset emails product-neutral (for example “Confirm your email” with the link), or give each product its own Supabase project later.

## 3. Stripe (you)

1. Activate your Stripe account (identity and bank details).
2. In test mode first, run from this repo:
   ```
   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs https://<your Goldilocks domain>
   ```
   It creates the product, the monthly and yearly prices, the customer portal and the webhook, and prints `STRIPE_WEBHOOK_SECRET`. Running it again is safe.
3. Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` to Vercel (preview first), redeploy, and buy a plan with card `4242 4242 4242 4242`. The account page should show the plan within a few seconds.
4. Repeat with the live key (`sk_live_...`) for production.

## 4. Legal (you)

1. `src/data/legal.ts`: set `GOVERNING_LAW` to your country or state. Until then the terms say the law of the country where you, the seller, live applies, without naming it.
2. Confirm `hello@avivbraun.com` receives mail; it is the contact on every page.
3. Have a lawyer read `/terms` and `/privacy`. They were written to be plain and accurate about what the product does; they are not legal advice.

## 5. Database steps (you)

The files in [`database/`](database/README.md) add what newer features need. Run them in order in the Supabase SQL editor. They are safe to run twice and only touch Goldilocks functions and tables. The app notices each step by itself, so nothing needs a new deploy.

## 6. AI features: what they cost

Both stay off until the key is set and database step 2 has run. Before every call the server sets aside the most it can cost. When the month's limit is reached it says no, and the person types their plans or edits their text by hand.

| Feature | Who can use it | Cost of one use | Limits |
|---|---|---|---|
| Read a pricing page, `claude-opus-5-6` | Anyone with a free account | About 5 cents, 17 at most | 10 pages a month for each person |
| Read a pricing page, `claude-haiku-5-5` | The same | About a tenth of a cent, under 1 at most | The same |
| Rewrite a recommendation, Claude Haiku 4.5 | Paid plans | Under 2 cents | 10 an hour for each address |

All of them share one hard limit: **$20 a month** unless `MODEL_MONTHLY_LIMIT_USD` says otherwise. That is about 400 page reads with Opus.

- The costs come from list prices and typical page lengths. They have not been measured on a real key yet.
- To use the cheaper model, set `PLAN_READER_MODEL=claude-haiku-5-5`. Try it on a few real pages first.
- `claude-opus-5-6` needs an Anthropic account that keeps data for 30 days, which is the normal setting.
- Set a spending limit in the Anthropic Console too. It is a second lock on the same door.

## Known limits

- Teams: inviting teammates into one workspace is not built yet, so no page or plan mentions it. Each person has their own account.
- Response caps per study (50 free, 500 Starter, 5,000 Team) are enforced in the database.
- Trials are 14 days with no card. When a trial ends, the account drops to the free plan.
