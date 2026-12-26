import { money, num, timeText } from './format';
import { changesFrom, comparedWith, changeText, packFacts, percent, planNotes, shareText, surveyedPlan, verdictOf } from './pack';
import { buyersFrom, comparePlans, fitToday, poorFit, splitToday, type PackResult } from './packModel';
import { chosenOption, hasRange } from './project';
import { DEFAULT_TEST, factsIn, list, MAX_SPLIT_WEEKS, recommend, sampleSizePerArm, type Fact, type FactKind, type Line, type OptionPlan, type Recommendation, type TestPlan } from './recommendation';
import { SEGMENT_LABEL, SEGMENTS, type Pack, type Study } from './types';

const WEEKS_A_MONTH = 52 / 12;

/**
 * The recommendation when a saved option was picked: the plans to move to, what that does to revenue,
 * who leaves, and how to test the whole change. Null when no option is picked or there is no range yet.
 */
export function recommendOption(study: Study, trim = true): Recommendation | null {
  const pack = study.pack;
  const option = chosenOption(study);
  if (!pack || !option) return null;
  const today = surveyedPlan(pack);
  const main = option.plans.find((p) => p.id === pack.surveyed);
  const base = recommend(study, { ...study.rec, price: main?.price, currentPrice: pack.unsold ? undefined : today?.price }, trim);
  if (!base) return null;

  const per = study.billing === 'annual' ? 'a year' : 'a month';
  const m = (v: number) => money(v, study.currency, v % 1 !== 0 ? 2 : 0);
  const rough = (v: number) => m(v < 10 ? Math.round(v * 100) / 100 : Math.round(v));
  const fact = (key: string, label: string, value: number, display: string, kind: FactKind, source: string): Fact => ({ key, label, value, display, kind, source });
  const answers = buyersFrom(study.responses, trim);
  const result = comparePlans(answers, pack, option.plans);
  const all = packFacts(study, { ...pack, draft: option.plans }, answers, result);
  for (const p of option.plans) {
    const t = pack.today.find((x) => x.id === p.id);
    if (p.price !== t?.price) all.push(fact(`newPrice.${p.id}`, `${p.name}, new price`, p.price, m(p.price), 'entered', `The price in the option you saved, ${per}.`));
  }
  const find = (key: string) => all.find((f) => f.key === key) ?? base.facts.find((f) => f.key === key);
  const now = pack.unsold ? 'your first idea' : 'today';
  const word = study.sample ? 'simulated answers' : 'answers';
  const count = find('answers')!;
  const revenue = result.revenue ? find('revenue')! : null;
  const leave = find('leave')!;
  const low = find('range.low')!;
  const high = find('range.high')!;

  const plans: OptionPlan[] = [
    ...option.plans.map((p) => ({ name: p.name, before: pack.today.find((t) => t.id === p.id) ? m(pack.today.find((t) => t.id === p.id)!.price) : null, after: m(p.price), notes: planNotes(pack, p, m, false) })),
    ...pack.today.filter((t) => !option.plans.some((p) => p.id === t.id)).map((t) => ({ name: t.name, before: m(t.price), after: null, notes: [] })),
  ];

  // ---- Why
  const why: Line[] = [];
  if (result.revenue && revenue) why.push(['Each answer is one buyer who picks the plan that suits them best. With these plans, new buyers bring in ', revenue, `${comparedWith(result.revenue, now)}.`]);
  const alone = changesFrom(pack, option.plans, m)
    .map((c) => ({ ...c, span: comparePlans(answers, pack, c.plans).revenue }))
    .filter((c) => c.span !== null)
    .sort((a, b) => b.span!.mid - a.span!.mid);
  if (alone.length > 1) {
    const top = alone[0];
    const last = alone[alone.length - 1];
    const one = (c: (typeof alone)[number], key: string) => fact(key, `${c.text}, alone`, c.span!.mid, changeText(c.span!), 'estimated', 'The same comparison with only this change.');
    if (verdictOf(top.span!) === 'more') why.push([`What helps most: ${lower(top.text)}. On its own, that brings in `, one(top, 'alone.best'), '.']);
    if (verdictOf(last.span!) === 'less') why.push([`What costs you: ${lower(last.text)}. On its own, that brings in `, one(last, 'alone.worst'), '.']);
  }
  if (main) {
    const accept = find('accept');
    why.push([
      `${main.name} at `,
      base.priceFact,
      base.position === 'inside' ? ' is inside the range buyers accept, ' : ` is ${base.position} the range buyers accept, `,
      low,
      ' to ',
      high,
      ...(accept ? ['. ', accept, ' of them find that price fine.'] : ['.']),
    ]);
  }
  if (result.join.high >= 0.015) why.push(['New buyers who take no plan ', pack.unsold ? 'in your first idea' : 'today', ' would add ', fact('join', 'New buyers you would win', result.join.mid, shareText(result.join), 'estimated', `Compared with the number of buyers you win ${now === 'today' ? 'today' : 'with your first idea'}, from the same repeats.`), ' to your customers.']);

  // ---- Risks
  const risks: Line[] = [];
  const verdict = result.revenue && verdictOf(result.revenue);
  if (verdict === 'less') risks.push(['The comparison says these plans bring in less, not more. Have another reason for them before you go ahead.']);
  if (verdict === 'unclear') risks.push(['The range runs from less to more, so these plans could also earn less than ', now, '. The test below settles it.']);
  if (result.leave.high >= 0.005) {
    const sizes = SEGMENTS.filter((s) => result.bySize[s].buyToday > 0 && result.bySize[s].leave.high >= 0.05).sort((a, b) => result.bySize[b].leave.mid - result.bySize[a].leave.mid);
    const line: Line = [leave, ` of the buyers you win ${now === 'today' ? 'today' : 'with your first idea'} would buy nothing.`];
    if (sizes.length) {
      const s = sizes[0];
      line.push(` ${SEGMENT_LABEL[s]} is hit hardest: `, fact(`leave.${s}`, `${SEGMENT_LABEL[s]} buyers who would leave`, result.bySize[s].leave.mid, shareText(result.bySize[s].leave), 'estimated', `From ${num(result.bySize[s].answers)} ${SEGMENT_LABEL[s]} ${word}.`), ' of them leave.');
    }
    risks.push(line);
  }
  const reason = result.reasons[0];
  if (reason && result.noneThen >= 0.05) {
    const what = reason.kind === 'must' ? `they won’t buy without ${pack.features.find((f) => f.id === reason.featureId)?.name ?? 'a feature'} and can’t pay for a plan that has it` : reason.kind === 'seats' ? 'they have more users than a plan they could pay for allows' : reason.kind === 'doubt' ? 'the price makes them doubt the quality' : 'every plan costs more than they would pay';
    risks.push([fact('none', 'Buyers who take no plan', result.noneThen, percent(result.noneThen), 'estimated', 'The middle of the repeats, with these plans.'), ` of all buyers would take no plan. The most common reason: ${what}.`]);
  }
  const assumed = [
    ...(pack.today.length > 1 && !splitToday(pack.today).typed ? ['who takes which plan today'] : []),
    ...(pack.features.length && all.some((f) => f.key.startsWith('must.') && f.kind === 'assumed') ? ['which features buyers can’t do without'] : []),
    ...(all.some((f) => f.key.startsWith('seats.') && f.kind === 'assumed') ? ['how many users a company has'] : []),
  ];
  if (assumed.length) risks.push([`Part of this rests on starting values nobody has confirmed: ${list(assumed)}. Fill them in on the Packages page to firm it up.`]);

  const test = optionTest({ study, pack, result, now, rough, per, fact, base });
  const limits = [...base.limits];
  const thin = SEGMENTS.filter((s) => result.bySize[s].answers > 0 && result.bySize[s].answers < 20);
  if (thin.length) limits.push([`Under 20 answers came from ${list(thin.map((s) => SEGMENT_LABEL[s]))}, so what happens there is a guess.`]);
  if (!pack.unsold && poorFit(fitToday(answers, pack))) limits.push(['The answers don’t match who takes which plan today, so the change in revenue is rougher than usual. The Packages page shows the difference.']);
  if (pack.today.length > 1 || option.plans.length > 1)
    limits.push([
      pack.unsold
        ? 'The survey asked about one plan. What buyers would pay for the others is a rough guess until you sell them.'
        : pack.today.length > 1
          ? 'The survey asked about one plan. What buyers would pay for the others follows from who buys them today.'
          : 'The survey asked about one plan. What buyers would pay for a new one is a rough guess until you sell it.',
    ]);

  const summary: Line = revenue && result.revenue ? ['New buyers would bring in ', revenue, `${comparedWith(result.revenue, now)}, based on `, count, ` ${word}.`] : ['Nobody in these answers would buy ', pack.unsold ? 'your first idea' : 'what you sell today', ', so there is nothing to compare with. This rests on ', count, ` ${word}.`];
  const seen = new Map<string, Fact>();
  for (const f of [...factsIn([summary, ...why, ...risks, test.intro, ...test.steps, ...limits]), ...test.facts, ...all]) seen.set(f.key, f);
  return { ...base, title: `Go with “${option.name}”`, summary, why, risks, test, limits, facts: [...seen.values()], option: { name: option.name, before: pack.unsold ? 'First idea' : 'Today', plans } };
}

/** What a project recommends: the option that was picked, or else a price. */
export const recommendationFor = (study: Study, trim = true): Recommendation | null => (hasRange(study) ? (recommendOption(study, trim) ?? recommend(study, study.rec ?? {}, trim)) : null);

const lower = (s: string) => (/^(Adding|Taking|Dropping) /.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function optionTest(x: { study: Study; pack: Pack; result: PackResult; now: string; rough: (v: number) => string; per: string; fact: (key: string, label: string, value: number, display: string, kind: FactKind, source: string) => Fact; base: Recommendation }): TestPlan {
  const { study, pack, result, rough, per, fact } = x;
  const inputs = study.rec ?? {};
  const buyers = inputs.buyers ?? DEFAULT_TEST.buyers;
  const buyRate = inputs.buyRate ?? DEFAULT_TEST.buyRate;
  const pc = (v: number) => `${Math.round(v * 100)}%`;
  const buyersFact = x.base.test.facts.find((f) => f.key === 'test.buyers')!;
  const rateFact = x.base.test.facts.find((f) => f.key === 'test.buyRate')!;
  const ask: Line = ['Ask everyone who says no for their reason. With few buyers, ten honest answers tell you more than the percentage.'];

  // Nothing on sale to compare with, or nobody buying it: start selling and watch what happens.
  if (pack.unsold || !result.paidToday || !result.paidThen)
    return {
      mode: 'switch',
      facts: [buyersFact, rateFact],
      intro: ['There is nothing on sale to compare with, so start with these plans and watch what new buyers do.'],
      steps: [
        ['Show every new buyer these plans for eight weeks, and count how many become customers. This plan assumes ', rateFact, ' of ', buyersFact, ' a month.'],
        ['Note which plan each of them takes. If almost nobody takes one, buyers don’t see what it is for.'],
        ask,
      ],
    };

  const paidNow = fact('test.paidNow', 'What a customer pays today, on average', result.paidToday, rough(result.paidToday), 'estimated', `Averaged over the buyers who take one of today’s plans, ${per}.`);
  const paidThen = fact('test.paidThen', 'What a customer would pay, on average', result.paidThen, rough(result.paidThen), 'estimated', `Averaged over the buyers who take one of the new plans, ${per}.`);
  const needed = Math.min(1, (buyRate * result.paidToday) / result.paidThen);
  const pass = fact('test.pass', 'Share who must still buy', needed, `${(needed * 100).toFixed(1)}%`, 'estimated', `${pc(buyRate)} times ${rough(result.paidToday)} divided by ${rough(result.paidThen)}. Above this share, the new plans earn more.`);
  const perArm = sampleSizePerArm(buyRate, needed);
  const weeks = Math.ceil((perArm * 2) / (Math.max(1, buyers) / WEEKS_A_MONTH));
  const pay: Line = ['Keep the new plans if at least ', pass, ' of the buyers who see them become customers. They would pay about ', paidThen, ' on average instead of ', paidNow, ', so at that share you earn the same.'];
  if (Number.isFinite(weeks) && weeks <= MAX_SPLIT_WEEKS) {
    const armFact = fact('test.perArm', 'Buyers needed for each set of plans', perArm, num(perArm), 'estimated', `Enough to tell ${pc(buyRate)} from ${(needed * 100).toFixed(1)}% with 95% confidence and an 80% chance of seeing a real difference.`);
    const weeksFact = fact('test.weeks', 'Length of the test', weeks, timeText(weeks), 'estimated', `${num(perArm * 2)} buyers at ${num(buyers)} a month.`);
    return {
      mode: 'split',
      facts: [buyersFact, rateFact, pass, armFact, weeksFact, paidNow, paidThen],
      intro: ['With ', buyersFact, ' new buyers a month you can compare old and new plans side by side in ', weeksFact, '.'],
      steps: [['Show half of your new buyers the new plans and the other half today’s plans. Leave current customers on what they have.'], ['Keep going until about ', armFact, ' buyers have seen each set.'], pay],
    };
  }
  return {
    mode: 'switch',
    facts: [buyersFact, rateFact, pass, paidNow, paidThen],
    intro: ['A side by side test would take too long with ', buyersFact, ' new buyers a month, so switch for a fixed time instead.'],
    steps: [['Show every new buyer the new plans for eight weeks. Leave current customers on what they have.'], pay, ask],
  };
}
