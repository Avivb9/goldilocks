# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

B2B product marketers, product leaders and founders who are setting a price for the first time or changing an existing one. They work alone or with a small pricing group, usually weeks before a packaging refresh, and need to defend a number to their CEO and sales leadership.

## Product Purpose

Goldilocks is a pricing-research workspace. It runs Van Westendorp price-sensitivity studies (field a survey or import a CSV), models packaging and pricing scenarios against a synthetic market of 2,000 prospects, and turns the result into a recommendation memo with an A/B price-test plan. Success: the user walks into the pricing meeting with an accepted price range, a chosen scenario with its tradeoffs, and a test plan, instead of a spreadsheet and a gut call.

## Positioning

Research → model → decision in one place. Every number is computed by tested, deterministic code (Van Westendorp intersections, a seeded choice model, two-proportion sample sizes), and the standard memo is filled from those computed numbers. The optional AI memo marks any number it cannot trace back to them. Survey tools stop at the curves; spreadsheets stop at the model; Goldilocks ends at the memo.

## Operating Context

- Workflow: Study (draft → fielding → analysis) → Packaging lab (tiers, seat limits, 10 features, market sliders) → Scenarios (save, compare up to 3 vs baseline) → Memo (recommendation, risks, A/B plan, rollout, comms checklist; copy as markdown, print to PDF).
- Public survey links at `/s/:slug` are taken by respondents, not users.
- Desktop-first working tool; marketing pages must work on mobile.

## Capabilities and Constraints

- Vite + React 18 + Tailwind v4 + Zustand (localStorage), Recharts. Accounts, live surveys and billing run on Supabase, Stripe and Vercel functions; the sample workspace runs in the browser.
- Sample workspace "Tidepool" with three seeded studies, scenarios and one memo. Optional AI-written memo endpoint (`api/memo.js`) with a grounding check.
- Commercial model: Free, Starter at $10 and Team at $40 a month, 20% off yearly, Business on request. Limits are live studies and answers per study. No real customers, testimonials or usage numbers exist.
- Terminology: accepted range (PMC to PME), fewest objections (OPP), seen as normal (IPP), scenario, baseline, memo. The abbreviations appear only in the method and the help page.

## Brand Commitments

- Name: Goldilocks. Main line: "Know what price your buyers will accept, before you announce it."
- Must stand as its own brand, visually unrelated to Foil and Tierly.

## Evidence on Hand

- Real: the computation engine and its unit tests, the seeded Tidepool demo data (synthetic, must be labelled as sample).
- Absent, never fabricate: customers, logos, testimonials, revenue outcomes.

## Product Principles

1. Show the math: every recommendation traces to a computed number the user can inspect.
2. One path from question to decision: each screen points to the next step.
3. Teach the method in place: Van Westendorp jargon is explained where it appears, not in a manual.
4. Sample data is honest sample data.
