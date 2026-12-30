# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

B2B product marketers, product leaders and founders who are setting a price for the first time or changing an existing one. They work alone or with a small pricing group, usually weeks before a packaging refresh, and need to defend a number to their CEO and sales leadership.

## Product Purpose

Goldilocks is a pricing-research workspace. It runs Van Westendorp price-sensitivity studies (field a survey or import a CSV), compares other prices and plans on the buyers who answered, and turns the result into a one-page recommendation with a price-test plan. Success: the user walks into the pricing meeting with an accepted price range, a chosen option with its tradeoffs, and a test plan, instead of a spreadsheet and a gut call.

## Positioning

Research → model → decision in one place. Every number is computed by tested, deterministic code (Van Westendorp intersections, a choice model built from the survey answers, two-proportion sample sizes) and shows whether it was measured, estimated, typed in or assumed. The optional AI rewrite marks any number it cannot trace back to them. Survey tools stop at the curves; spreadsheets stop at the model; Goldilocks ends at a decision people can check.

## Operating Context

- Workflow: one project with four stages: Ask (survey link or CSV), Range (accepted range, company sizes, method), Packages (today's plans, a change to try, options, compare up to 3), Recommendation (price or option, reason, risk, price test; print, copy, edit as text, or share with a link).
- Other people: anyone with a link (`/r/:slug`) reads a recommendation and comments on its lines without an account. People invited to a project change everything in it with the owner. Both stay hidden until their database steps have run.
- Public survey links at `/s/:slug` are taken by respondents, not users.
- Desktop-first working tool; marketing pages must work on mobile.

## Capabilities and Constraints

- Vite + React 18 + Tailwind v4 + Zustand (localStorage), Recharts. Accounts, live surveys and billing run on Supabase, Stripe and Vercel functions; the sample workspace runs in the browser.
- The finished example, "Tidepool", has three projects with simulated answers, saved options and one text. Two optional AI features need a key and a monthly spending limit: rewriting a recommendation (`api/memo.js`) and reading a pricing page (`api/plans.ts`).
- Commercial model: Free (one live survey, 50 answers, the range, the price and its reasons), one project for $49 once (the full recommendation, sharing, 500 answers), Team at $79 a month or $756 a year (every project, 10 live surveys, 5,000 answers each, people working together). The prices are a first test. Payments stay closed, and everything stays free, until the launch steps have run. No real customers, testimonials or usage numbers exist.
- Terminology: project, accepted range (PMC to PME), fewest objections (OPP), seen as normal (IPP), today, option, recommendation. The abbreviations appear only in the method and the help page.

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
