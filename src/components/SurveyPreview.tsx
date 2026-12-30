import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye } from 'lucide-react';
import { useState } from 'react';
import { currencySymbol } from '../logic/format';
import { parseMoney } from '../logic/parseMoney';
import { SEGMENT_SIZE, SEGMENTS, type AskedFeature, type BillingPeriod, type Currency, type Segment, type SurveyQuestions } from '../logic/types';
import { FeatureQuestions, NO_PICKS, type Picks } from './FeatureQuestions';
import { Input } from './ui';

export const QKEYS: (keyof SurveyQuestions)[] = ['tooCheap', 'cheap', 'expensive', 'tooExpensive'];

/** Puts the product name into a question. */
export function fillProduct(q: string, product: string) {
  return q.replace(/\{product\}/g, product.trim() || 'this product');
}

export interface PreviewSurvey {
  product: string;
  about: string;
  brand: string;
  currency: Currency;
  billing: BillingPeriod;
  questions: SurveyQuestions;
  features?: AskedFeature[];
}

/** How long the survey is, in the words buyers see. */
export const surveyLength = (features: AskedFeature[] | undefined) => (features?.length ? 'Six quick questions, about two minutes.' : 'Four quick questions, about a minute.');

/** The survey exactly as buyers see it, answerable but never recorded. */
export function SurveyPreview({ d }: { d: PreviewSurvey }) {
  const sym = currencySymbol(d.currency);
  const empty = { tooCheap: '', cheap: '', expensive: '', tooExpensive: '' };
  const [vals, setVals] = useState<Record<keyof SurveyQuestions, string>>(empty);
  const [submitted, setSubmitted] = useState(false);
  const [size, setSize] = useState<Segment | null>(null);
  const [picks, setPicks] = useState<Picks>(NO_PICKS);
  const nums = QKEYS.map((k) => parseMoney(vals[k]) ?? NaN);
  const filled = nums.filter((n) => n > 0).length;
  let orderError: string | null = null;
  for (let i = 1; i < 4; i++) {
    if (vals[QKEYS[i]] !== '' && vals[QKEYS[i - 1]] !== '' && nums[i] <= nums[i - 1]) {
      orderError = `This should be higher than your answer to question ${i}.`;
      break;
    }
  }
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-muted">
        <Eye size={14} /> What your buyers see
      </div>
      <div className="overflow-hidden rounded-[10px] border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-1.5 border-b border-line bg-sunken px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="ml-3 truncate text-[12px] text-muted">{d.brand.trim() || 'Pricing survey'}</span>
        </div>
        <div className="p-5">
          <div className="text-[18px] leading-snug font-semibold">What would you pay for {d.product.trim() || 'your product'}?</div>
          <p className="mt-1 mb-4 text-[13.5px] leading-relaxed text-muted">{d.about.trim() ? `${d.about.trim().replace(/([^.!?…])$/, '$1.')} ` : ''}{surveyLength(d.features)}</p>
          <div className="mb-4 h-1 overflow-hidden rounded-full bg-sunken">
            <div className="h-full bg-brand-500 transition-all" style={{ width: `${(filled / 4) * 100}%` }} />
          </div>
          <div className="mb-5">
            <div id="preview-size" className="mb-1.5 text-[13.5px] font-medium">How large is your company?</div>
            <div role="group" aria-labelledby="preview-size" className="grid grid-cols-3 gap-1.5">
              {SEGMENTS.map((s) => (
                <button
                  key={s}
                  aria-pressed={size === s}
                  onClick={() => setSize(s)}
                  className={clsx('rounded-[10px] border px-1.5 py-2 text-[12px] leading-tight', size === s ? 'border-pine bg-brand-100 font-semibold text-brand-900' : 'border-line-strong text-ink-2 hover:border-brand-400')}
                >
                  {SEGMENT_SIZE[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            {QKEYS.map((k, i) => (
              <div key={k}>
                <label htmlFor={`preview-${k}`} className="mb-1.5 block text-[13.5px] leading-snug text-ink">
                  <span className="mr-1 text-faint">{i + 1}.</span>
                  {fillProduct(d.questions[k], d.product)}
                </label>
                <Input
                  id={`preview-${k}`}
                  prefix={sym}
                  suffix={d.billing === 'monthly' ? '/ month' : '/ year'}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={vals[k]}
                  onChange={(e) => setVals({ ...vals, [k]: e.target.value })}
                />
              </div>
            ))}
          </div>
          {!!d.features?.length && (
            <div className="mt-4">
              <FeatureQuestions features={d.features} picks={picks} onChange={setPicks} idPrefix="preview" size="sm" />
            </div>
          )}
          <AnimatePresence>
            {orderError && (
              <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 text-[12px] text-dear-deep">
                {orderError}
              </motion.p>
            )}
          </AnimatePresence>
          {submitted ? (
            <div className="mt-5 rounded-[10px] bg-brand-50 p-3 text-center text-[12.5px] text-brand-900 ring-1 ring-brand-100">
              <div className="font-semibold">Thanks, that's everything.</div>
              <div className="mt-0.5 text-brand-800/80">People see this when they finish.</div>
              <button className="mt-2 text-[12px] font-semibold text-brand-700 underline-offset-2 hover:underline" onClick={() => { setVals(empty); setSize(null); setPicks(NO_PICKS); setSubmitted(false); }}>
                Reset preview
              </button>
            </div>
          ) : (
            <button
              disabled={filled < 4 || !!orderError}
              onClick={() => setSubmitted(true)}
              className="mt-5 h-9 w-full rounded-[10px] bg-brand-700 text-[13px] font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Submit answers
            </button>
          )}
          <p className="mt-2 text-center text-[12px] text-muted">Preview answers aren't recorded.</p>
        </div>
      </div>
    </div>
  );
}
