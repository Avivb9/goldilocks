import { describe, expect, it } from 'vitest';
import { seedStudies } from '../data/seed';
import { aiMemoToMarkdown, buildAiMemoInputs, checkGrounding } from './aiMemo';
import { verdictOf } from './pack';
import { buyersFrom, comparePlans } from './packModel';
import { chosenOption, projectStages, recommendedLine } from './project';
import { factsIn, plain, recommend, recommendationToMarkdown, type Recommendation } from './recommendation';
import { recommendationFor, recommendOption } from './recommendOption';
import type { Study } from './types';

const sample = seedStudies(0)[0];
const options = sample.pack!.options;
const pick = (id: string | undefined, patch: Partial<Study> = {}): Study => ({ ...sample, ...patch, pack: { ...sample.pack!, chosen: id } });
const text = (r: Recommendation) => [r.title, plain(r.summary), ...[...r.why, ...r.risks, r.test.intro, ...r.test.steps, ...r.limits].map(plain)].join('\n');

describe('recommending a saved option', () => {
  it('recommends a price until an option is picked', () => {
    expect(recommendOption(pick(undefined))).toBeNull();
    expect(recommendationFor(pick(undefined))!.option).toBeUndefined();
    expect(recommendationFor(pick(options[0].id))!.option!.name).toBe(options[0].name);
    // A deleted option leaves the id behind in an old copy of the workspace.
    expect(recommendationFor(pick('gone'))!.option).toBeUndefined();
  });

  it('needs a range first', () => {
    expect(recommendationFor(pick(options[0].id, { responses: sample.responses.slice(0, 10) }))).toBeNull();
  });

  it('says the same as the comparison', () => {
    for (const o of options) {
      const study = pick(o.id);
      const r = recommendOption(study)!;
      const result = comparePlans(buyersFrom(study.responses), study.pack!, o.plans);
      const revenue = r.facts.find((f) => f.key === 'revenue')!;
      expect(revenue.value).toBe(result.revenue!.mid);
      expect(plain(r.summary)).toContain(revenue.display);
      if (verdictOf(result.revenue!) === 'less') expect(text(r)).toMatch(/bring in less, not more/);
    }
  });

  it('shows every plan: what it costs today, what it would cost, and what changes', () => {
    const o = options[0];
    const r = recommendOption(pick(o.id))!;
    expect(r.option!.plans).toHaveLength(o.plans.length);
    expect(r.option!.plans.some((p) => p.before !== p.after || p.notes.length > 0)).toBe(true);
    const dropped = recommendOption({ ...sample, pack: { ...sample.pack!, chosen: 'x', options: [{ ...o, id: 'x', plans: o.plans.slice(0, 2) }] } })!;
    expect(dropped.option!.plans.slice(-1)[0]).toMatchObject({ after: null });
    expect(recommendationToMarkdown(dropped)).toMatch(/no longer sold \(was \$/);
  });

  it('gives every number a source and a label', () => {
    const r = recommendOption(pick(options[0].id))!;
    const known = new Set(r.facts.map((f) => f.key));
    for (const f of factsIn([r.summary, ...r.why, ...r.risks, r.test.intro, ...r.test.steps, ...r.limits])) expect(known.has(f.key)).toBe(true);
    for (const f of r.facts) expect(f.source.length).toBeGreaterThan(15);
    expect(new Set(r.facts.map((f) => f.key)).size).toBe(r.facts.length);
    expect(r.facts.some((f) => f.kind === 'assumed')).toBe(true);
  });

  it('names what nobody has confirmed', () => {
    const today = sample.pack!.today.map(({ share: _, ...p }) => p);
    const r = recommendOption({ ...sample, pack: { ...sample.pack!, chosen: options[0].id, today } })!;
    expect(text(r)).toMatch(/starting values nobody has confirmed: .*who takes which plan today/);
  });

  it('plans a first sale, not a comparison, when nothing is sold yet', () => {
    const r = recommendOption({ ...sample, pack: { ...sample.pack!, chosen: options[0].id, unsold: true } })!;
    expect(text(r)).not.toMatch(/today/i);
    expect(plain(r.test.intro)).toMatch(/nothing on sale/);
  });

  it('writes prices the way the project asks for them', () => {
    const study = pick(options[0].id, { currency: 'EUR', billing: 'annual' });
    const r = recommendOption({ ...study, pack: { ...study.pack!, options: study.pack!.options.map((o) => ({ ...o, name: 'Dearer plans' })) } })!;
    expect(recommendationToMarkdown(r)).not.toContain('$');
    expect(recommendationToMarkdown(r)).toContain('€');
  });

  it('shows in the project bar', () => {
    const study = pick(options[0].id);
    expect(chosenOption(study)!.name).toBe(options[0].name);
    expect(recommendedLine(study)).toBe(options[0].name);
    expect(projectStages(study).slice(-1)[0]).toMatchObject({ note: options[0].name, done: true });
    expect(recommendedLine(pick(undefined))).toBe(`$${recommend(sample)!.price} a month`);
  });

  it('gives the AI writer only numbers it can trace, ranges included', () => {
    const study = pick(options[0].id);
    const r = recommendOption(study)!;
    const inputs = buildAiMemoInputs(study, r);
    const memo = { recommendation: inputs.findings.summary, rationale: inputs.findings.why, risks: inputs.findings.risks, priceTestPlan: [] };
    expect(checkGrounding(memo, inputs).untraced.map((h) => h.text)).toEqual([]);
    expect(aiMemoToMarkdown(memo, inputs)).toContain(options[0].name);
  });
});
