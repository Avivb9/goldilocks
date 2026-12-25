import { BookOpen, FlaskConical, GitCompareArrows, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, PageHeader } from '../components/ui';
import { useStore } from '../store/useStore';

const SECTIONS = [
  {
    icon: FlaskConical,
    title: 'How the accepted range is worked out',
    body: [
      'The survey uses the Van Westendorp method. Each person names four prices: too cheap (they doubt the quality), cheap (a bargain), expensive (they would still consider it) and too expensive (they would walk away).',
      'For every price we count the share of people who gave each answer. "Too cheap" and "cheap" fall as the price rises. "Expensive" and "too expensive" climb. "Not cheap" and "not expensive" are the people left over.',
      'The accepted range runs from the point where "too cheap" crosses "not cheap" to the point where "too expensive" crosses "not expensive". Fewest objections is where "too cheap" crosses "too expensive". Seen as normal is where "cheap" crosses "expensive". Research papers call these four points PMC, PME, OPP and IPP.',
      'Ignore extreme answers leaves out anyone whose prices sit far from everyone else\'s (Tukey fences on the log of each answer, 1.5× IQR). You can switch it off. Crossings are found by linear interpolation on a 240-point price grid.',
      'Goldilocks recommends a price once a study has 50 answers. That is our own floor, not a guarantee: more answers, from people who would really buy, make the range steadier.',
      'The method measures what people say about price. It does not measure what they will do, so test a price before you roll it out.',
    ],
  },
  {
    icon: SlidersHorizontal,
    title: 'How the Packaging lab works',
    body: [
      'The lab runs on 2,000 simulated buyers, split evenly across SMB, Mid-market and Enterprise. Each one needs a number of seats, has must-have and nice-to-have features, puts a value on the product and has a budget. They are an example market, not your customers, and your survey answers do not change them.',
      'A buyer considers a plan only if it has enough seats, includes every must-have and fits their budget. Of the plans that qualify, they pick the one worth the most to them after paying for it, or buy nothing.',
      'Results are weighted by the company sizes you set and scaled to your monthly trials (qualified leads × trial rate). Annual billing lowers the price for the share of accounts that choose it.',
      '"Money left on the table" is about customers who would still buy the same plan at a 20% higher price. "Moved to a cheaper plan" counts customers who now pick a cheaper plan than in the baseline. Pricing teams call that cannibalization. New monthly revenue is what they call new MRR, and revenue per customer is ARPA.',
    ],
  },
  {
    icon: GitCompareArrows,
    title: 'Scenarios and memos',
    body: [
      'A scenario is a saved copy of the plans and market assumptions. The baseline is the one you compare with, usually what you sell today. Set another one as the baseline and every comparison follows.',
      'A memo combines one scenario with one study, and every number in it comes from those two. The size of the price test uses a two-proportion z-test at alpha 0.05 and 80% power.',
    ],
  },
];

export function HelpPage() {
  const setIntroOpen = useStore((s) => s.setIntroOpen);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Help and method" description="What each number means and how it is worked out." />
      <div className="space-y-4">
        {SECTIONS.map((s) => (
          <Card key={s.title} className="p-6">
            <div className="flex items-center gap-2 text-[16px] font-semibold">
              <s.icon size={17} className="text-brand-700" /> {s.title}
            </div>
            <div className="mt-3 space-y-2.5">
              {s.body.map((p) => (
                <p key={p.slice(0, 24)} className="text-[14px] leading-relaxed text-ink-2">
                  {p}
                </p>
              ))}
            </div>
          </Card>
        ))}
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <span className="flex items-center gap-2 text-[14px] text-ink-2">
            <BookOpen size={16} className="text-brand-700" /> New here? Start with the welcome, or look at a finished study.
          </span>
          <span className="flex gap-4 text-[13px] font-medium">
            <button className="text-brand-700 hover:text-brand-800" onClick={() => setIntroOpen(true)}>
              Show the welcome
            </button>
            <Link to="/studies/pro-q3/analysis" className="text-brand-700 hover:text-brand-800">
              See a finished study →
            </Link>
          </span>
        </Card>
        <p className="px-1 text-[13px] text-muted">
          Something unclear or broken? Write to{' '}
          <a className="font-medium text-brand-700 underline underline-offset-2" href="mailto:hello@avivbraun.com?subject=Goldilocks%20help">
            hello@avivbraun.com
          </a>
          . See what changed lately in the{' '}
          <Link className="font-medium text-brand-700 underline underline-offset-2" to="/changelog">
            changelog
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
