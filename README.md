# Goldilocks

**Know what price your buyers will accept, before you announce it.**

**Live:** https://goldilocks-pricing.vercel.app

Goldilocks asks your buyers four price questions (the Van Westendorp method) and shows the range they accept. You can then try other prices and plans on the buyers who answered, and share a one-page recommendation with the price, the reason, the risk and how to test it.

The example shows an invented company, Tidepool, with simulated answers. Your own projects are stored apart from it and never mix with it.

---

## Run it locally

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm run build      # tsc --noEmit + vite build -> dist/
npm run preview    # serve the production build
npm test           # vitest: the maths, CSV import, the server functions and the database files
npx tsc --noEmit                 # types, app
npx tsc --noEmit -p tsconfig.api.json   # types, server functions
```

`npm run dev` serves the pages only. The server functions in `api/` run on Vercel, or locally with `vercel dev`. Without them the app works, and the features that need them stay hidden.

What needs a key, a database step or an account is listed in [`LAUNCH.md`](LAUNCH.md).

---

## One project, four stages

| Stage | What it does |
| --- | --- |
| **Ask** | A survey link (`/s/:slug`) with four price questions, or a CSV file. Rows that can't be used are listed with the reason. Real links need an account. |
| **Range** | The answer in one sentence, a chart with the accepted range, company sizes once there are enough answers, and the method on request: four curves, four price points, every answer. No price is recommended below 50 answers. |
| **Packages** | The plans you sell today, next to a change you try. One result, as a range. Details on request: who stops buying, company sizes, a price sweep, what each input rests on. Save options and compare up to three. |
| **Recommendation** | One page with the price or the plans, the reason, the risk and a price test with a sample size. Select a number to see where it came from. Print it, copy it, take it over as your own text, or share it with a link (`/r/:slug`) that people open and comment on without an account. |

Charging is off until the owner turns it on (see [`LAUNCH.md`](LAUNCH.md)). Then a project can be paid for once, or a whole team by the month or year. On Free, the recommendation shows the price, the reason and its limits, and asks for a payment for the rest. Projects made before charging began stay open (`src/logic/unlock.ts`).

People can work on one project together: the owner invites them by email address, and changes join field by field (`src/logic/team.ts`). Sharing and teams appear once their database steps have run.

Also: search across projects and saved options (Ctrl/Cmd+K), keyboard shortcuts (`?`), a finished example, and settings.

Old addresses (`/studies/...`, `/lab`, `/scenarios`, `/memos/...`) still lead to the right place.

Design system: [`DESIGN.md`](DESIGN.md). Product context: [`PRODUCT.md`](PRODUCT.md).

## Architecture

```
api/         Server functions on Vercel
  plans.ts        reads a public pricing page into plans
  memo.js         rewrites a recommendation
  invite.ts       emails an invitation to a project
  billing/        Stripe checkout, portal and webhook
  _budget.ts      one hard monthly limit for all model calls
  _page.ts        opens a web page safely: public addresses only, with limits
  _saas.ts        accounts, usage and billing in Supabase
database/    Numbered SQL steps for the shared Supabase project, with tests
src/
  logic/     Deterministic and unit-tested. No React.
    vanWestendorp.ts    curves, intersections, extreme answers
    packModel.ts        buyers made from answers, plan choice, ranges
    pack.ts             plans, options and features: every change to them
    recommendation.ts   the recommendation and where each number came from
    sharedPage.ts       the copy behind a link, and comments on its lines
    team.ts             joins what several people changed in one project
    unlock.ts           what waits for a payment, and for whom
    csv.ts              import with row checks, export
  data/      The example and all shared copy
  store/     Zustand, saved in the browser and synced to an account
  components/, pages/
```

Each page loads its own code when it is opened (`src/lib/page.tsx`).

### Van Westendorp

For each price on a 240-point grid:

- *too cheap* and *cheap* are the share whose answer is at or above the price (descending)
- *expensive* and *too expensive* are the share whose answer is at or below the price (ascending)
- *not cheap* = 1 − cheap, *not expensive* = 1 − expensive

Intersections are found by linear interpolation between grid points (the midpoint is used when curves coincide over a run):

| Point | Curves |
| --- | --- |
| PMC, point of marginal cheapness | too cheap × not cheap |
| PME, point of marginal expensiveness | too expensive × not expensive |
| OPP, optimal price point | too cheap × too expensive |
| IPP, indifference price point | cheap × expensive |

In the product these four are called the accepted range (PMC to PME), fewest objections (OPP) and seen as normal (IPP). Outlier trimming uses Tukey fences (1.5× IQR) on the log of each answer. `src/logic/vanWestendorp.test.ts` checks the math on a dataset with analytically known answers (PMC 25, OPP 35, IPP 35, PME 45) and on a two-respondent hand-computed case.

Seed respondents: a lognormal reference price per segment, then four answers as noisy multiples of it, rounded the way people round and sorted so too cheap < cheap < expensive < too expensive.

### Packages

Every person who answered becomes one buyer. Their four prices say what the surveyed plan is worth to them, their company size sets how many users they need, and their picks say which features they must have or would pay extra for. A buyer can take a plan when it has their must-haves and enough users, and takes the one that is worth the most to them after the price, or buys nothing.

- **Today is the anchor.** With a real split between the plans on sale, the model is fitted until it reproduces that split. Without one it assumes the plans sell equally, and says so.
- **Always a range.** The comparison is rerun on resampled answers, and with buyers giving up at different points between the price they called expensive and the one they called too expensive. The result is the span of those runs, as a difference from today.
- **Always labelled.** Every input is measured, estimated, typed in or assumed. Anything assumed can be replaced.

`src/logic/packModel.test.ts` checks that two companies with different plans and answers get different results for a reason that can be explained.

### Price test

The sample size for each group uses the two-proportion z-test at 95% confidence (two-sided) and 80% power. If a side by side test would take too long, the plan suggests one price at a time.

### Where AI is used

Two optional features, both off until a key and a monthly spending limit are in place (see `LAUNCH.md`):

- **Reading a pricing page.** The server opens the page, removes the code, and asks a model to copy the plans. It never calculates. A price that does not appear in the page's text is dropped, and the person checks the plans before they are used.
- **Rewriting a recommendation.** The model gets the figures that were already calculated, never single answers. Every number in the reply is matched against those figures, and any that can't be traced is marked.

---

## Notes

- Work is saved in `localStorage` under `goldilocks-workspace-v2`, and synced once someone has an account.
- Printing uses the browser's print window with a print stylesheet that shows only the recommendation.
