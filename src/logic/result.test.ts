import { describe, expect, it } from 'vitest';
import { defaultQuestions, seedScenarios, seedStudies } from '../data/seed';
import { aiMemoToMarkdown, buildAiMemoInputs } from './aiMemo';
import { askedTier, closestTier, generateMemo } from './memo';
import { labPrice, sameCurrencyAsLab, studyMoney, studyRange } from './studyPrice';
import type { Study, VWResponse } from './types';
import { computeTrimmed, hasEnough, MIN_ANSWERS } from './vanWestendorp';
import { vwSummary } from './vwSummary';

const answers = (n: number): VWResponse[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `a${i}`, segment: 'mid', tooCheap: 10 + (i % 20), cheap: 31 + (i % 20), expensive: 52 + (i % 20), tooExpensive: 73 + (i % 20), submittedAt: '', source: 'import',
  }));
const extreme: VWResponse = { id: 'far', segment: 'mid', tooCheap: 5000, cheap: 9000, expensive: 15000, tooExpensive: 30000, submittedAt: '', source: 'import' };
const summary = (rs: VWResponse[]) => {
  const r = computeTrimmed(rs);
  return vwSummary({ r, currency: 'USD', segment: 'all', trimmed: r.received - r.n, product: 'the plan', bySegment: {} });
};

describe('the 50-answer floor counts answers received', () => {
  it('still recommends when one of 50 answers is left out as extreme', () => {
    const r = computeTrimmed([...answers(MIN_ANSWERS - 1), extreme]);
    expect(r.received).toBe(MIN_ANSWERS);
    expect(r.n).toBe(MIN_ANSWERS - 1);
    expect(hasEnough(r)).toBe(true);
    expect(summary([...answers(MIN_ANSWERS - 1), extreme])).toMatch(/1 extreme answer ignored/);
  });

  it('gives no price at 49', () => {
    expect(hasEnough(computeTrimmed(answers(49)))).toBe(false);
    expect(summary(answers(49))).toMatch(/49 answers.*waits for 50/);
  });
});

describe('survey questions follow the billing period', () => {
  it('asks for a yearly price on a yearly study', () => {
    const yearly = Object.values(defaultQuestions('annual')).join(' ');
    expect(yearly).toMatch(/annual/);
    expect(yearly).not.toMatch(/month|a annual/);
    expect(Object.values(defaultQuestions('monthly')).join(' ')).toMatch(/month/);
  });
});

describe('study prices next to lab prices', () => {
  it('turns a yearly price into a monthly one and says which it is', () => {
    expect(labPrice({ billing: 'annual' }, 1200)).toBe(100);
    expect(labPrice({ billing: 'monthly' }, 100)).toBe(100);
    expect(labPrice({ billing: 'annual' }, null)).toBeNull();
    expect(studyMoney({ currency: 'USD', billing: 'annual' }, 900)).toBe('$900 a year');
    expect(studyRange({ currency: 'EUR', billing: 'monthly' }, { pmc: 51, pme: 105 })).toBe('€51 to €105');
    expect(sameCurrencyAsLab({ currency: 'EUR' })).toBe(false);
  });
});

describe('memo text', () => {
  const [baseline, , ...rest] = seedScenarios();
  const scenarios = [seedScenarios()[1], ...rest];
  const study = seedStudies(0)[0];
  const memo = (patch: Partial<Study>, scenario = scenarios[0]) => generateMemo({ scenario, baseline, study: { ...study, ...patch }, date: new Date('2026-01-05') });

  it('does not compare a euro survey with dollar plans', () => {
    const text = memo({ currency: 'EUR' });
    expect(text).toMatch(/€\d+ to €\d+/);
    expect(text).toMatch(/Convert one of them/);
    expect(text).not.toMatch(/inside that range|outside that range/);
  });

  it('puts a yearly survey next to monthly plans as a monthly price', () => {
    const yearly = study.responses.map((r) => ({ ...r, tooCheap: r.tooCheap * 12, cheap: r.cheap * 12, expensive: r.expensive * 12, tooExpensive: r.tooExpensive * 12 }));
    const text = memo({ billing: 'annual', responses: yearly });
    expect(text).toMatch(/a year\. That is \$\d+ to \$\d+ a month\./);
    // The same people at the same price must land on the same side of the range.
    expect(/is inside that range/.test(text)).toBe(/is inside that range/.test(memo({})));
  });

  it('judges the plan the survey asked about, not the plan that changed', () => {
    const tiers = baseline.tiers;
    expect(askedTier({ product: 'Tidepool Pro plan', name: 'Q3' }, tiers)?.name).toBe('Pro');
    expect(askedTier({ product: 'Tidepool', name: 'Starter price check' }, tiers)?.name).toBe('Starter');
    expect(askedTier({ product: 'Tidepool', name: 'Starter against Pro' }, tiers)).toBeNull();
    expect(askedTier({ product: 'Product suite', name: 'Prospects' }, tiers)).toBeNull();

    const starterChange = seedScenarios().find((s) => s.tiers[0].price !== baseline.tiers[0].price && s.tiers[1].price === baseline.tiers[1].price)!;
    const text = memo({}, starterChange);
    expect(text).toMatch(/Pro at \$79 is inside that range\./);
    expect(text).toMatch(/did not ask about Starter/);
    expect(text).not.toMatch(/Starter at \$39 is (inside|outside)/);
  });

  it('compares with the closest price, and says so, when the study names no plan', () => {
    const topOnly = scenarios.find((s) => s.tiers[2].price !== baseline.tiers[2].price)!;
    const text = memo({ product: 'Tidepool', name: 'Q3' }, topOnly);
    expect(text).toMatch(/does not name one of these plans\. Pro at \$\d+ has the closest price/);
    expect(text).toMatch(/The study is not tied to a plan/);
    expect(text).not.toMatch(/Business at \$\d+ is outside/);
    expect(closestTier(baseline.tiers, 25).name).toBe('Starter');
    expect(closestTier(baseline.tiers, 500).name).toBe('Business');
  });

  it('tests every price that changes and leaves out moves that did not happen', () => {
    for (const s of scenarios) {
      const text = memo({}, s);
      const tested = text.match(/What we test:.*$/m)![0];
      s.tiers.forEach((t, i) => {
        const changed = t.price !== baseline.tiers[i].price;
        expect(tested.includes(`${t.name} at $${t.price}`)).toBe(changed);
      });
      expect(text.match(/Who moves\..*$/m)![0]).not.toMatch(/\b0 /);
    }
  });

  it('says so when the answers give no range', () => {
    expect(computeTrimmed([]).pmc).toBeNull();
    const text = memo({ responses: [] });
    expect(text).toMatch(/gives no accepted range/);
    expect(text).not.toMatch(/not yet defined|\$NaN|undefined|null/);
  });

  it('is readable for every sample scenario', () => {
    for (const s of scenarios) {
      const text = memo({}, s);
      expect(text).toMatch(/^## Summary$/m);
      expect(text).not.toMatch(/NaN|undefined|Infinity|\bnull\b/);
      expect(text).not.toMatch(/MRR|ARPA|cohort|elasticity|feature fence|TL;DR/);
      expect(text).not.toMatch(/ {2,}\S|\.\.|\s\./);
    }
  });

  it('gives the AI version the survey currency for survey figures only', () => {
    const inputs = buildAiMemoInputs({ scenario: scenarios[0], baseline, study: { ...study, currency: 'EUR' } });
    expect(inputs.figures.find((f) => f.key === 'vw.pmc')!.display).toMatch(/^€/);
    expect(inputs.figures.find((f) => f.key === 'model.mrr')!.display).toMatch(/^\$/);
    expect(aiMemoToMarkdown({ recommendation: 'Go.', rationale: [], risks: [], priceTestPlan: [] }, inputs)).toMatch(/^## Recommendation$/m);
  });
});
