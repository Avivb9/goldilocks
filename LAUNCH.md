# Goldilocks launch checklist

The code for accounts, billing, legal pages and the paid feature is in place. These are the steps that need your accounts, money or signature. Do them in order.

## 1. Server settings on Vercel

| Variable | What it does | Status |
|---|---|---|
| `SAAS_SERVER_SECRET` | Lets the server meter usage and update billing in Supabase. | Set (production and preview) |
| `ANTHROPIC_API_KEY` | Turns on the two AI features (section 6). They also need database step 2. | Not set yet |
| `MODEL_MONTHLY_LIMIT_USD` | The most all AI features together may cost in a month. | Optional; 20 without it |
| `PLAN_READER_MODEL` | Which model reads pricing pages (section 6). | Optional; `claude-opus-5-6` without it |
| `RESEND_API_KEY` | Sends the emails that invite people to a project (section 7). They also need database step 4. | Not set yet |
| `MAIL_FROM` | The sender of those emails, for example `Goldilocks <hello@your-domain>`. The domain must be verified in Resend. | Not set yet |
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
   It creates the one-off price for a project, the monthly and yearly prices for Team, the customer portal and the webhook, and prints `STRIPE_WEBHOOK_SECRET`. The amounts come from `src/data/prices.json`, which the site reads too. Running it again is safe.
3. Run database step 5 (section 5).
4. Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` to Vercel (preview first) and redeploy. Pay for one project with card `4242 4242 4242 4242`, then buy Team. Both should show in the app within a few seconds.
5. Repeat with the live key (`sk_live_...`) for production.

**Payments open by themselves** once both Stripe settings, `SAAS_SERVER_SECRET`, database step 5 and all three prices are in place. Until then the site says that payments are not open yet and everyone gets the full recommendation at no cost. Projects made before payments open keep it for good.

The prices are a first test, not a finding: $49 once for a project, $79 a month or $756 a year for Team. To change one, edit `src/data/prices.json`, run the script again and deploy.

When you refund a project in Stripe, its full recommendation closes again by itself.

## 4. Legal (you)

1. `src/data/legal.ts`: set `GOVERNING_LAW` to your country or state. Until then the terms say the law of the country where you, the seller, live applies, without naming it.
2. Confirm `hello@avivbraun.com` receives mail; it is the contact on every page.
3. Have a lawyer read `/terms` and `/privacy`. They were written to be plain and accurate about what the product does; they are not legal advice.

## 5. Database steps (you)

The files in [`database/`](database/README.md) add what newer features need. Run them in order in the Supabase SQL editor. They are safe to run twice and only touch Goldilocks functions and tables. The app notices each step by itself, so nothing needs a new deploy.

| Step | What people get |
|---|---|
| 1 | Two survey questions about features |
| 2 | The spending limit that both AI features need before they work |
| 3 | A link that opens a recommendation without an account, and comments on its lines |
| 4 | Inviting people to work on the same project (Team plan). Needs step 3 |
| 5 | Paying for one project, and one free Team trial for each account. Needs step 4 |
| 6 | Daily totals of the main steps, without names or addresses. Needs step 5 |

The help page, the privacy policy, the plans and the changelog mention sharing, teams, payments and totals only after their steps have run.

After step 6, `select * from saas.gl_funnel(30);` in the SQL editor shows the last 30 days: projects made, surveys sent, surveys that reached 20 and 50 answers, recommendations opened, payment pages opened and payments. Watch how many sent surveys reach 50 answers.

## 6. AI features: what they cost

Both stay off until the key is set and database step 2 has run. Before every call the server sets aside the most it can cost. When the month's limit is reached it says no, and the person types their plans or edits their text by hand.

| Feature | Who can use it | Cost of one use | Limits |
|---|---|---|---|
| Read a pricing page, `claude-opus-5-6` | Anyone with a free account | About 5 cents, 17 at most | 10 pages a month for each person |
| Read a pricing page, `claude-haiku-5-5` | The same | About a tenth of a cent, under 1 at most | The same |
| Rewrite a recommendation, Claude Haiku 4.5 | Team plan and its trial | Under 2 cents | 10 an hour for each address |

All of them share one hard limit: **$20 a month** unless `MODEL_MONTHLY_LIMIT_USD` says otherwise. That is about 400 page reads with Opus.

- The costs come from list prices and typical page lengths. They have not been measured on a real key yet.
- To use the cheaper model, set `PLAN_READER_MODEL=claude-haiku-5-5`. Try it on a few real pages first.
- `claude-opus-5-6` needs an Anthropic account that keeps data for 30 days, which is the normal setting.
- Set a spending limit in the Anthropic Console too. It is a second lock on the same door.

## 7. Invitation emails (you)

Without this step inviting works too: the person who invites copies the link and sends it.

1. Create a Resend account and verify your sending domain (DNS records).
2. Set `RESEND_API_KEY` and `MAIL_FROM` on Vercel and redeploy. The button in the app changes to “Send the invite” by itself.

What it costs: Resend's free plan covers 3,000 emails a month and 100 a day. The next plan is $20 a month for 50,000 (looked up in December 2026). The database allows 5 emails for one invite, one every 2 minutes, and 60 a day for each person who invites.

## Known limits

- Shared projects: changes reach the others within about 10 seconds, not letter by letter. One project has room for 25 invited people. An invite runs out after 14 days.
- Two people who change the same field at the same moment end up with one version, and the app says whose was kept. Two people who write in the same text both keep their paragraphs.
- Answers per survey: 50 on Free, 500 in a project someone paid for, 5,000 on Team. The database enforces them. Starter is no longer sold; an account that still has it keeps 500.
- A Team trial is 14 days with no card, once for each account. When it ends, the account drops to the free plan.
- The closed part of a recommendation is worked out in the browser from the person's own answers, so someone technical could still reach it. The answer limits, sharing with a team and the AI rewrite are checked on the server.
