import { FEATURE_NAME } from '../data/features';
import { priceSweep, simulate, type SimResult } from './choiceModel';
import { money, num, pct, relChange, shortDate, signedPct } from './format';
import { labPrice, sameCurrencyAsLab, studyMoney, studyRange } from './studyPrice';
import { computeTrimmed, type VWResult } from './vanWestendorp';
import type { Scenario, Study, Tier } from './types';

/** Two-proportion z-test sample size per arm (alpha 0.05 two-sided, power 0.80). */
export function sampleSizePerArm(p1: number, p2: number): number {
  const z = 1.96 + 0.8416;
  const diff = Math.abs(p1 - p2);
  if (diff < 1e-6) return Infinity;
  return Math.ceil((z * z * (p1 * (1 - p1) + p2 * (1 - p2))) / (diff * diff));
}

export interface MemoInputs {
  scenario: Scenario;
  baseline: Scenario;
  study: Study;
  date?: Date;
  /** Who is writing the memo. Left out of the text when unknown. */
  author?: string;
}

export interface MemoFacts {
  vw: VWResult;
  result: SimResult;
  baseResult: SimResult;
  focusTier: Tier;
  focusBaseTier: Tier;
  mde: number;
  perArm: number;
  weeks: number;
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

/**
 * The plan a study asked about, found by its name in the product or study title ("Tidepool Pro plan" is Pro).
 * Null when no plan, or more than one, is named: the range then can't be tied to a plan with certainty.
 */
export function askedTier(study: Pick<Study, 'name' | 'product'>, tiers: Tier[]): Tier | null {
  const named = (text: string) => tiers.filter((t) => t.name.trim() && words(text).includes(words(t.name)));
  const byProduct = named(study.product);
  if (byProduct.length) return byProduct.length === 1 ? byProduct[0] : null;
  const byName = named(study.name);
  return byName.length === 1 ? byName[0] : null;
}

/** The plan priced nearest to what buyers see as normal. Used when the study does not name a plan. */
export function closestTier(tiers: Tier[], normal: number): Tier {
  const gap = (t: Tier) => Math.abs(Math.log(Math.max(1, t.price) / Math.max(1, normal)));
  return tiers.reduce((best, t) => (gap(t) < gap(best) ? t : best), tiers[0]);
}

/** "a", "a and b", "a, b and c" */
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function tierLine(t: Tier, base?: Tier): string {
  const seats = t.seatLimit === null ? 'unlimited seats' : `up to ${t.seatLimit} seats`;
  const priceChange = base && base.price !== t.price ? ` (from ${money(base.price)})` : '';
  const added = base ? t.features.filter((f) => !base.features.includes(f)) : [];
  const removed = base ? base.features.filter((f) => !t.features.includes(f)) : [];
  const changes = [
    ...added.map((f) => `adds ${FEATURE_NAME[f]}`),
    ...removed.map((f) => `drops ${FEATURE_NAME[f]}`),
    ...(base && base.seatLimit !== t.seatLimit ? [`seat limit ${base.seatLimit ?? 'unlimited'} → ${t.seatLimit ?? 'unlimited'}`] : []),
  ];
  const feats = t.features.map((f) => FEATURE_NAME[f]).join(', ');
  return `- **${t.name}: ${money(t.price)} a month**${priceChange}, ${seats}. Includes ${feats || 'the core product only'}.${changes.length ? ` _Change: ${changes.join('; ')}._` : ''}`;
}

export function memoFacts({ scenario, baseline, study }: MemoInputs): MemoFacts {
  const vw = computeTrimmed(study.responses);
  const baseResult = simulate(baseline.tiers, baseline.assumptions);
  const result = simulate(scenario.tiers, scenario.assumptions, undefined, baseResult.choices, baseline.tiers);
  // Focus tier: the tier with the biggest price move, else the middle tier
  let focusIdx = 1;
  let biggest = 0;
  scenario.tiers.forEach((t, i) => {
    const b = baseline.tiers[i];
    const d = b ? Math.abs(t.price - b.price) / b.price : 0;
    if (d > biggest) {
      biggest = d;
      focusIdx = i;
    }
  });
  const focusTier = scenario.tiers[focusIdx] ?? scenario.tiers[0];
  const focusBaseTier = baseline.tiers[focusIdx] ?? focusTier;
  const p1 = baseResult.conversion;
  const p2raw = result.conversion;
  // Smallest effect worth detecting at our volume: the modeled change, or 20% relative, whichever is larger
  const mde = Math.max(Math.abs(p2raw - p1), p1 * 0.2);
  const perArm = sampleSizePerArm(p1, p1 + (p2raw >= p1 ? mde : -mde));
  const trialsPerWeek = (scenario.assumptions.leads * scenario.assumptions.trialRate * 12) / 52;
  const weeks = Math.max(2, Math.ceil((perArm * 2) / Math.max(1, trialsPerWeek)));
  return { vw, result, baseResult, focusTier, focusBaseTier, mde, perArm, weeks };
}

export function generateMemo(inputs: MemoInputs): string {
  const { scenario, baseline, study } = inputs;
  const date = inputs.date ?? new Date();
  const f = memoFacts(inputs);
  const { vw, result: r, baseResult: b, focusTier } = f;
  const dMrr = relChange(r.mrr, b.mrr);
  const dConv = relChange(r.conversion, b.conversion);
  const dArpa = relChange(r.arpa, b.arpa);
  const focusIdx = scenario.tiers.indexOf(focusTier);
  const sweep = priceSweep(scenario.tiers, focusIdx, scenario.assumptions);
  // Plan prices are dollars a month. The survey may have asked for a yearly price, or in another currency.
  const crosses = vw.pmc !== null && vw.pme !== null;
  const comparable = sameCurrencyAsLab(study) && crosses;
  const lo = labPrice(study, vw.pmc) ?? 0;
  const hi = labPrice(study, vw.pme) ?? 0;
  // The range belongs to the plan the survey asked about, which is not always the plan that changes most.
  const asked = askedTier(study, scenario.tiers);
  const ippMonthly = labPrice(study, vw.ipp);
  const judged = asked ?? (comparable && ippMonthly ? closestTier(scenario.tiers, ippMonthly) : focusTier);
  const inRange = comparable && judged.price >= lo && judged.price <= hi;
  const oppMonthly = labPrice(study, vw.opp);
  const vsIpp = ippMonthly ? relChange(judged.price, ippMonthly) : 0;
  const recommend = dMrr > 0.005;
  const an = /^(8|11|18)$/.test(String(f.weeks)) || String(f.weeks).startsWith('8') ? 'an' : 'a';
  const trials =
    Math.abs(dConv) < 0.0005 ? 'About as many trials turn into customers' : `${pct(Math.abs(dConv), 1)} ${dConv < 0 ? 'fewer' : 'more'} trials turn into customers`;
  const rangeTxt = studyRange(study, vw);
  const perMonth = study.billing === 'annual' && comparable ? ` That is ${money(lo)} to ${money(hi)} a month.` : '';
  const placed = !comparable
    ? `The survey was priced in ${study.currency} and the plans below are in USD, so this memo does not say whether ${judged.name} at ${money(judged.price)} is inside the range. Convert one of them before you decide.`
    : (asked
        ? `${judged.name} at ${money(judged.price)} is ${inRange ? 'inside' : 'outside'} that range.`
        : `The study does not name one of these plans. ${judged.name} at ${money(judged.price)} has the closest price, and it is ${inRange ? 'inside' : 'outside'} that range.`) +
      ` It is ${Math.abs(vsIpp) < 0.01 ? 'right at the price seen as normal' : `${pct(Math.abs(vsIpp), 0)} ${vsIpp > 0 ? 'above' : 'below'} the price seen as normal`}.` +
      (inRange && oppMonthly !== null && judged.price > oppMonthly * 1.1
        ? ` The survey alone would start at ${money(oppMonthly)}, where the fewest people object. This option is priced higher, so expect more objections, and let the test below decide.`
        : '') +
      (asked && asked !== focusTier ? ` The survey did not ask about ${focusTier.name}, so nothing in it supports or rules out ${money(focusTier.price)}.` : '');

  const said = crosses
    ? `People in "${study.name}" accept ${rangeTxt}.${perMonth} The fewest people object at ${studyMoney(study, vw.opp)}, and ${studyMoney(study, vw.ipp)} is the price they see as normal. ${placed}`
    : `The answers in "${study.name}" do not meet at one price, so the study gives no accepted range. Everything below rests on the simulated market alone.`;

  const risks: string[] = [];
  if (dConv < -0.02)
    risks.push(
      `**Fewer trials turn into customers.** The share falls from ${pct(b.conversion)} to ${pct(r.conversion)}. What to do: keep today's price for people already on a trial, and watch how many stay active in their first week.`,
    );
  if (r.cannibalization.customers >= 1)
    risks.push(
      `**Some customers pick a cheaper plan.** About ${num(r.cannibalization.customers, 0)} accounts a month step down, which costs ${money(Math.abs(r.cannibalization.mrr))} a month. What to do: give each plan one clear reason to upgrade, and check after 30 days whether it works.`,
    );
  if (comparable && !inRange)
    risks.push(
      `**Outside the accepted range.** ${judged.name} at ${money(judged.price)} is outside the range people accepted in the survey, ${rangeTxt}. What to do: show what is new before people see the price, and test before a full rollout.`,
    );
  if (comparable && !asked)
    risks.push(
      `**The study is not tied to a plan.** It does not name one, so this memo compares its range with ${judged.name}. What to do: check that ${judged.name} is what people were asked about, and treat the other prices as untested.`,
    );
  if (comparable && asked && asked !== focusTier)
    risks.push(
      `**No survey behind the ${focusTier.name} price.** The study asked about ${asked.name}. What to do: run a short study on ${focusTier.name} before you change its price.`,
    );
  risks.push(
    `**The revenue figures are simulated.** They come from a market of example buyers, not from the survey answers. What people say they would pay also differs from what they do. What to do: decide on the price test below, not on this memo.`,
  );
  if (r.leftOnTable.share > 0.3)
    risks.push(
      `**Some customers would pay more.** ${pct(r.leftOnTable.share, 0)} of new customers would still buy their plan at a 20% higher price. What to do: look at add-ons for the heaviest users once this change has settled.`,
    );

  const moves = [
    r.upgrades >= 0.5 && `${num(r.upgrades, 0)} pick a higher plan`,
    r.won >= 0.5 && `${num(r.won, 0)} buy who did not before`,
    r.cannibalization.customers >= 0.5 && `${num(r.cannibalization.customers, 0)} pick a cheaper plan`,
    r.lost >= 0.5 && `${num(r.lost, 0)} no longer buy`,
  ].filter((x): x is string => !!x);
  const repriced = scenario.tiers.flatMap((t, i) => {
    const was = baseline.tiers[i];
    return was && was.price !== t.price ? [`${t.name} at ${money(t.price)} (today ${money(was.price)})`] : [];
  });
  const tested = repriced.length ? `${list(repriced)} ${repriced.length > 1 ? 'together bring' : 'brings'}` : 'the new plans bring';

  const trialsMonth = scenario.assumptions.leads * scenario.assumptions.trialRate;
  const perArmTxt = isFinite(f.perArm) ? num(f.perArm) : 'n/a';

  return `# ${scenario.name}: pricing recommendation

_${inputs.author ? `Prepared by ${inputs.author} · ` : ''}${shortDate(date.toISOString())} · Sources: "${study.name}" (${num(vw.received)} ${study.sample ? 'simulated ' : ''}answers${vw.received > vw.n ? `, ${num(vw.received - vw.n)} left out as extreme` : ''}) and the scenario "${scenario.name}" compared with "${baseline.name}"_

## Summary

${recommend ? 'We recommend moving to the plans below.' : 'We do not recommend these plans as they stand.'} In the simulated market, new monthly revenue goes from ${money(b.mrr)} to ${money(r.mrr)} (${signedPct(dMrr, 1)}). ${trials}, and average revenue per customer goes from ${money(b.arpa)} to ${money(r.arpa)} (${signedPct(dArpa, 1)}). ${recommend ? `Confirm it with ${an} ${f.weeks}-week price test before rolling it out to everyone.` : `If there is another reason to go ahead, ${an} ${f.weeks}-week price test would show whether the simulation is too pessimistic.`}

## ${recommend ? 'Recommended plans' : 'Plans we looked at'}

${scenario.tiers.map((t, i) => tierLine(t, baseline.tiers[i])).join('\n')}

Annual billing has a ${pct(scenario.assumptions.annualDiscount, 0)} discount. The simulation expects ${pct(r.annualShare, 0)} of new customers to take it.

## Why

1. **What buyers said.** ${said}
2. **Revenue.** With ${num(trialsMonth)} trials a month, new monthly revenue goes from ${money(b.mrr)} to ${money(r.mrr)} (${signedPct(dMrr, 1)}). New customers go from ${num(b.customers)} to ${num(r.customers)} a month.
3. **Who buys what.** ${r.tiers.map((t) => `${t.name}: ${pct(t.customerShare, 0)} of new customers, ${pct(t.mrrShare, 0)} of new revenue`).join('. ')}.
4. **Room to move.** In the simulation, ${focusTier.name} brings in the most at ${money(sweep.optimum.price)}${sweep.optimum.price === focusTier.price ? ', the price proposed here' : ` (${signedPct(relChange(sweep.optimum.mrr, sweep.current.mrr), 1)} revenue compared with ${money(focusTier.price)})`}.${focusTier.price < sweep.optimum.price ? ' Staying below it keeps more customers and leaves room for a second step.' : focusTier.price > sweep.optimum.price ? ` This option goes above it.${inRange && judged === focusTier ? ' The survey range allows that, but the simulation brings in less.' : ' The simulation brings in less there.'}` : ''}
5. **Who moves.** ${moves.length ? `Compared with "${baseline.name}", of the accounts that start a trial each month: ${list(moves)}.` : `Nearly every account picks the same plan as with "${baseline.name}".`}

## Risks, and what to do about them

${risks.map((x) => `- ${x}`).join('\n')}

## Price test plan

- **What we test:** whether ${tested} in more revenue per trial, while the share of trials that turn into customers falls by no more than ${(f.mde * 100).toFixed(1)} percentage points.
- **How it runs:** half of new trials see today's plans and half see the new ones, chosen at random by account. Existing customers are not part of it.
- **What decides it:** new monthly revenue per trial. **Also watch:** the share of trials that turn into customers (${pct(b.conversion)} today), which plans people pick, and how many choose annual billing.
- **How many trials:** ${perArmTxt} in each half, enough to detect a change of ${(f.mde * 100).toFixed(1)} percentage points (alpha 0.05, power 0.80). At ${num(trialsMonth)} trials a month that takes about **${f.weeks} weeks**. A smaller change would not show up, so read revenue per trial as a direction, not a precise number.
- **When to stop early:** the share of trials that turn into customers falls by more than ${(f.mde * 200).toFixed(1)} percentage points, or requests for a discount rise by more than 20%.
- **How to decide:** roll out if revenue per trial is up and neither stop rule was met. If not, go back to today's plans and try another option.

## Suggested rollout

- **Existing customers** keep their current price for 12 months, then move with 60 days' notice and a one-time 20% first-year discount on annual plans.
- **Week 0:** brief sales, customer success and support. Prepare the new pricing page without publishing it.
- **Weeks 1–${f.weeks}:** run the price test on new trials only.
- **Week ${f.weeks + 1}:** read the result and decide. If it goes ahead, move all new signups in one step.
- **Week ${f.weeks + 5}:** send the first notices to existing customers whose price will change.

## Checklist before launch

- [ ] Pricing page and plan comparison updated (${scenario.tiers.map((t) => t.name).join(', ')})
- [ ] One page for sales: what changed, who it affects and answers to likely objections
- [ ] Support reply for existing customers who ask about the change
- [ ] Upgrade messages in the product match the new plans
- [ ] Email to existing customers (60 days' notice)
- [ ] Billing system: new plans added, annual discount at ${pct(scenario.assumptions.annualDiscount, 0)}
- [ ] Revenue forecast updated after the test, not from the simulated ${signedPct(dMrr, 1)}
- [ ] Help articles and changelog updated
`;
}
