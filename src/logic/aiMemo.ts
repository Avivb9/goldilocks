import { FACT_LABEL, plain, type Recommendation } from './recommendation';
import type { Study } from './types';

/**
 * One number the model is allowed to cite. `value` is what the grounding check
 * compares against; `display` is how the app would write it.
 */
export interface Figure {
  key: string;
  label: string;
  value: number;
  display: string;
  /** Whether it was measured, estimated, entered or assumed. */
  basis: string;
}

export interface AiMemoInputs {
  project: { name: string; product: string; answers: number };
  title: string;
  /** What Goldilocks already concluded. The model may reword it, not change it. */
  findings: { summary: string; plans?: string[]; why: string[]; risks: string[]; test: string[]; limits: string[] };
  figures: Figure[];
  conventions: string[];
}

export interface AiMemo {
  recommendation: string;
  rationale: string[];
  risks: string[];
  priceTestPlan: string[];
}

export interface GroundingHit {
  text: string;
  value: number;
  traced: boolean;
  matchedLabel?: string;
}

export interface Grounding {
  total: number;
  traced: number;
  hits: GroundingHit[];
  untraced: GroundingHit[];
}

/** Collects the finished recommendation and every figure in it. Raw answers are never part of it. */
export function buildAiMemoInputs(study: Study, r: Recommendation): AiMemoInputs {
  return {
    project: { name: study.name, product: study.product, answers: r.answers },
    title: r.title,
    findings: {
      summary: plain(r.summary),
      ...(r.option ? { plans: r.option.plans.map((p) => `${p.name}: ${p.after ?? 'no longer sold'}${p.before && p.before !== p.after ? `, was ${p.before}` : ''}${p.notes.length ? `. ${p.notes.join(', ')}` : ''}`) } : {}),
      why: r.why.map(plain),
      risks: r.risks.map(plain),
      test: [plain(r.test.intro), ...r.test.steps.map(plain)],
      limits: r.limits.map(plain),
    },
    figures: r.facts.map((f) => ({ key: f.key, label: f.label, value: f.value, display: f.display, basis: FACT_LABEL[f.kind] })),
    conventions: [
      `The survey asked for a price ${study.billing === 'annual' ? 'a year' : 'a month'} in ${study.currency}.`,
      ...(r.sample ? ['These are sample data with simulated answers. Say so in the recommendation.'] : []),
      'A comparison of two prices assumes 95% confidence and 80% power.',
    ],
  };
}

/** Numbers that are part of the test conventions above, so they are traceable too. */
const CONVENTION_VALUES = [95, 80];

const NUMBER_RE = /-?\$?\d[\d,]*(?:\.\d+)?%?/g;

function parseNumber(token: string): number | null {
  if (!token) return null;
  const n = Number(token.replace(/[$,%\s]/g, ''));
  return isFinite(n) ? n : null;
}

/**
 * Rounding tolerance. Tight on purpose: loose matching lets an invented number
 * land near a real one and pass. Small figures allow 0.05 absolute (so "5"
 * traces to 4.92); larger ones allow 0.5% relative (so "$20,500" traces to
 * $20,549.15, but "1,842" does not trace to $1,860).
 */
function matches(value: number, target: number): boolean {
  const t = Math.abs(target);
  if (Math.abs(value) < 100 || t < 100) return Math.abs(value - target) <= 0.05;
  return Math.abs(value - target) / t <= 0.005;
}

/**
 * Pulls every number out of the generated memo and checks it against the figures
 * that were sent to the model. Anything that doesn't match is flagged in the UI.
 */
export function checkGrounding(memo: AiMemo, inputs: AiMemoInputs): Grounding {
  const text = [memo.recommendation, ...(memo.rationale ?? []), ...(memo.risks ?? []), ...(memo.priceTestPlan ?? [])].join('\n');
  const hits: GroundingHit[] = [];
  const seen = new Set<string>();
  for (const token of text.match(NUMBER_RE) ?? []) {
    const value = parseNumber(token);
    if (value === null) continue;
    const key = `${token}|${value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // A figure is traceable by its exact value or by the rounded form the app displays.
    const figure = inputs.figures.find((f) => {
      if (matches(value, f.value)) return true;
      // The display can carry words after the number, such as "55 weeks" or "27% higher".
      // A range shows two of them: "7% to 26% less".
      return (f.display.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).some((x) => {
        const shown = parseNumber(x);
        return shown !== null && matches(value, shown);
      });
    });
    const convention = !figure && CONVENTION_VALUES.some((v) => matches(value, v));
    hits.push({
      text: token,
      value,
      traced: !!figure || convention,
      matchedLabel: figure?.label ?? (convention ? 'Test-design convention' : undefined),
    });
  }
  const untraced = hits.filter((h) => !h.traced);
  return { total: hits.length, traced: hits.length - untraced.length, hits, untraced };
}

/** Renders the structured response as the markdown the memo screen displays. */
export function aiMemoToMarkdown(memo: AiMemo, inputs: AiMemoInputs, date = new Date()): string {
  const d = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const list = (items: string[]) => items.map((x) => `- ${x}`).join('\n');
  const ordered = (items: string[]) => items.map((x, i) => `${i + 1}. ${x}`).join('\n');
  return `# ${inputs.title}

_${d} · Based on ${inputs.project.answers.toLocaleString('en-US')} answers in “${inputs.project.name}”_

## Recommendation

${memo.recommendation}

## Why this price

${ordered(memo.rationale ?? [])}

## What could go wrong

${list(memo.risks ?? [])}

## How to test it

${list(memo.priceTestPlan ?? [])}
`;
}
