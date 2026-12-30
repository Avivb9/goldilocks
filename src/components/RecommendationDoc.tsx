import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { num, shortDate } from '../logic/format';
import type { Fact, FactKind, Line, OptionPlan, Recommendation } from '../logic/recommendation';
import type { Currency } from '../logic/types';
import { FactLine, FactTable } from './facts';
import { RangeStrip } from './RangeStrip';

/** Everything the page shows. The same shape is drawn in the app and on a shared link. */
export interface RecommendationView {
  r: Pick<Recommendation, 'title' | 'price' | 'range' | 'sample' | 'summary' | 'why' | 'risks' | 'test' | 'limits' | 'facts' | 'segments' | 'answers' | 'option'>;
  currency: Currency;
  today: number | null;
  note: string;
  from: string;
  date: string;
  collecting?: string;
}

/** Adds something under a line, such as comments. The id is stable for one version of the page. */
export type LineExtras = (id: string, text: Line) => ReactNode;

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-8 gap-y-3 border-t border-line-strong py-7 md:grid-cols-[168px_minmax(0,1fr)] print:grid-cols-[34mm_minmax(0,1fr)] print:gap-x-4 print:py-2.5">
      <h2 id={id} tabIndex={id ? -1 : undefined} className="scroll-mt-8 font-display text-[19px] leading-snug outline-none print:text-[13px]">
        {title}
      </h2>
      <div className="min-w-0 text-[16px] leading-[1.65] text-ink-2 print:text-[12px] print:leading-[1.45]">{children}</div>
    </section>
  );
}

function Lines({ id, lines, extras }: { id: string; lines: Line[]; extras?: LineExtras }) {
  return (
    <ul className="space-y-3 print:space-y-1.5">
      {lines.map((l, i) => (
        <li key={i} className="group/line relative max-w-[64ch] print:max-w-none">
          <FactLine line={l} />
          {extras?.(`${id}.${i}`, l)}
        </li>
      ))}
    </ul>
  );
}

/** Today's plans next to the ones to move to. */
function PlanTable({ before, plans }: { before: string; plans: OptionPlan[] }) {
  return (
    <table className="mt-9 mb-10 w-full border-collapse text-left print:mt-3 print:mb-3 print:text-[12px]">
      <caption className="sr-only">The plans to move to, next to what is sold now</caption>
      <thead>
        <tr className="text-[14px] text-muted print:text-[11px]">
          <th scope="col" className="pb-2.5 font-normal">Plan</th>
          <th scope="col" className="w-[24%] pb-2.5 text-right font-normal">{before}</th>
          <th scope="col" className="w-[24%] pb-2.5 text-right font-normal">New</th>
        </tr>
      </thead>
      <tbody>
        {plans.map((p) => {
          const moved = p.before !== p.after;
          return (
            <tr key={p.name} className="border-t border-line-strong align-baseline">
              <th scope="row" className="py-3.5 pr-3 font-normal print:py-1.5">
                <span className="block text-[17px] font-semibold print:text-[13px]">{p.name}</span>
                {p.notes.length > 0 && <span className="mt-0.5 block text-[14px] leading-snug text-muted print:text-[11px]">{p.notes.join('. ')}</span>}
              </th>
              <td className={`py-3.5 text-right text-[17px] text-muted tabular print:py-1.5 print:text-[13px] ${moved && p.before ? 'line-through decoration-1' : ''}`}>{p.before ?? 'Not sold'}</td>
              <td className="py-3.5 text-right print:py-1.5">
                {p.after ? (
                  <span className={`tabular print:text-[15px] ${moved ? 'font-display text-[24px] leading-none font-semibold' : 'text-[17px]'}`}>{p.after}</span>
                ) : (
                  <span className="text-[15px]">No longer sold</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const count = (facts: Fact[], kind: FactKind) => facts.filter((f) => f.kind === kind).length;

/** One page: the price, the reason, the risk, how to test it, and where every number came from. */
export function RecommendationDoc({ view, extras, locked }: { view: RecommendationView; extras?: LineExtras; /** Takes the place of the parts that wait for a payment. */ locked?: ReactNode }) {
  const { r, currency, today, note, from, date, collecting } = view;
  const [sources, setSources] = useState(false);
  const kinds = [
    [count(r.facts, 'measured'), 'measured'],
    [count(r.facts, 'estimated'), 'estimated'],
    [count(r.facts, 'entered'), 'typed in'],
    [count(r.facts, 'assumed'), 'assumed'],
  ].filter(([n]) => (n as number) > 0) as [number, string][];

  return (
    <article className="print-area rounded-[10px] border border-line bg-surface px-5 pt-7 pb-4 sm:px-8 md:px-12 md:pt-11">
      <p className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-[14px] text-muted print:text-[11px]">
        <span>
          Pricing recommendation{from && `, ${from}`}
        </span>
        <span>
          {shortDate(date)}
          {r.sample && <span className="font-semibold text-ink"> · Sample data, simulated answers</span>}
        </span>
      </p>
      <h1 className="mt-4 max-w-[17ch] font-display text-[clamp(36px,4.9vw,64px)] leading-[1.02] tracking-[-0.035em] text-balance print:mt-2 print:max-w-none print:text-[32px]">{r.title}</h1>
      <div className="group/line relative mt-4 max-w-[52ch] text-[clamp(17px,1.4vw,20px)] leading-relaxed text-ink-2 print:mt-2 print:max-w-none print:text-[13px]">
        <FactLine line={r.summary} />
        {collecting && ` ${collecting}`}
        {extras?.('summary', r.summary)}
      </div>
      {note.trim() && <p className="mt-5 max-w-[60ch] border-t border-line pt-5 text-[16px] leading-relaxed whitespace-pre-line text-ink print:mt-2 print:max-w-none print:pt-2 print:text-[12px]">{note.trim()}</p>}

      {r.option ? (
        <PlanTable before={r.option.before} plans={r.option.plans} />
      ) : (
        <RangeStrip
          className="mt-9 mb-10 print:mt-4 print:mb-4"
          currency={currency}
          price={r.price}
          today={today}
          rows={[{ label: 'All buyers', low: r.range[0], high: r.range[1], best: r.price }, ...r.segments]}
        />
      )}

      <Section title={r.option ? 'Why these plans' : 'Why this price'}>
        <Lines id="why" lines={r.why} extras={extras} />
      </Section>
      {!locked && <Section title="What could go wrong" id="rest">
        <Lines id="risk" lines={r.risks} extras={extras} />
      </Section>}
      {!locked && <Section title="How to test it">
        <div className="group/line relative max-w-[64ch] print:max-w-none">
          <FactLine line={r.test.intro} />
          {extras?.('test.intro', r.test.intro)}
        </div>
        <ol className="mt-4 space-y-3 print:mt-2 print:space-y-1.5">
          {r.test.steps.map((l, i) => (
            <li key={i} className="group/line relative grid max-w-[64ch] grid-cols-[28px_minmax(0,1fr)] print:max-w-none print:grid-cols-[18px_minmax(0,1fr)]">
              <span aria-hidden className="font-semibold text-ink tabular">
                {i + 1}
              </span>
              <div>
                <FactLine line={l} />
                {extras?.(`test.${i}`, l)}
              </div>
            </li>
          ))}
        </ol>
      </Section>}
      <Section title="What this can’t tell you">
        <Lines id="limit" lines={r.limits} extras={extras} />
      </Section>

      {locked}
      {locked ? (
        <p className="hidden border-t border-line-strong py-2 text-[11px] text-muted print:block">
          This is the first part of the recommendation. The risks, the test plan and the source of every number are not included.
        </p>
      ) : <div className="border-t border-line-strong py-4 print:py-2">
        <button
          type="button"
          aria-expanded={sources}
          aria-controls="fact-table"
          onClick={() => setSources((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-[15px] font-semibold no-print"
        >
          <span>
            Where every number comes from
            <span className="mt-0.5 block text-[14px] font-normal text-muted">{kinds.map(([n, k]) => `${num(n)} ${k}`).join(', ')}</span>
          </span>
          <ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform duration-200 ${sources ? 'rotate-180' : ''}`} />
        </button>
        <p className="hidden text-[11px] text-muted print:block">
          Numbers on this page: {kinds.map(([n, k]) => `${num(n)} ${k}`).join(', ')}. Made with Goldilocks from the project’s own survey answers.
        </p>
        {sources && (
          <div id="fact-table" className="mt-4 pb-3">
            <FactTable facts={r.facts} />
          </div>
        )}
      </div>}
    </article>
  );
}
