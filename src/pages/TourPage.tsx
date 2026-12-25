import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { ArrowRight, FlaskConical } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PrimaryLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { intro, tourDetail } from '../data/intro';

/**
 * The original first-run intro, kept as a public page at /tour.
 * Copy lives in src/data/intro.ts; edit it there.
 */

const EASE = [0.23, 1, 0.32, 1] as const;

function TourChart() {
  const reduce = useReducedMotion();
  const draw = (delay: number) => (reduce ? { initial: false as const } : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { delay, duration: 1.1, ease: EASE } });
  return (
    <svg viewBox="0 0 420 260" className="h-auto w-full" role="img" aria-label="Two price curves cross. Too cheap falls as price rises, too expensive climbs, and the band between them is the accepted range.">
      {[50, 100, 150, 200].map((y) => (
        <line key={y} x1="20" x2="400" y1={y} y2={y} stroke="var(--color-line)" />
      ))}
      <motion.rect
        x="150"
        y="20"
        width="130"
        height="200"
        fill="var(--color-vial)"
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2, duration: 0.4 }}
      />
      <motion.path d="M20 30 C 110 34, 150 120, 205 170 S 330 218, 400 220" fill="none" stroke="var(--color-cheap)" strokeWidth="3" strokeLinecap="round" {...draw(0.3)} />
      <motion.path d="M20 220 C 110 218, 170 200, 225 150 S 330 34, 400 30" fill="none" stroke="var(--color-dear)" strokeWidth="3" strokeLinecap="round" {...draw(0.5)} />
      <motion.g initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5, duration: 0.3 }}>
        <circle cx="214" cy="160" r="7" fill="var(--color-brand-900)" stroke="white" strokeWidth="3" />
        <text x="215" y="42" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--color-ink)">
          Accepted range
        </text>
      </motion.g>
      <text x="24" y="22" fontSize="12" fill="var(--color-ink)" fontWeight="600">
        Too cheap
      </text>
      <text x="396" y="22" fontSize="12" fill="var(--color-ink)" textAnchor="end" fontWeight="600">
        Too expensive
      </text>
      <text x="210" y="248" fontSize="12" fill="var(--color-faint)" textAnchor="middle">
        Price →
      </text>
    </svg>
  );
}

export function TourPage() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const container: Variants = { hidden: {}, show: { transition: { staggerChildren: reduce ? 0 : 0.06 } } };
  const item: Variants = reduce
    ? { hidden: { opacity: 1 }, show: { opacity: 1 } }
    : { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } } };

  useEffect(() => {
    document.title = 'Product tour | Goldilocks';
    window.scrollTo({ top: 0 });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') navigate('/');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />
      <div>
      <motion.main variants={container} initial="hidden" animate="show" className="mx-auto max-w-[1280px] px-5 pb-16 md:px-10">
        <div className="flex items-center justify-between border-b border-line py-4 text-[13.5px]">
          <span className="text-muted">Product tour · two minutes</span>
          <Link to="/" className="font-medium text-muted hover:text-ink">
            {intro.skip} the tour <span className="ml-1 hidden text-faint sm:inline">Esc</span>
          </Link>
        </div>

        <div className="grid items-center gap-10 pt-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div>
            <motion.h1 variants={item} className="font-display text-[clamp(38px,4.8vw,64px)] leading-[1.04] tracking-[-0.03em] [text-wrap:balance]">
              {intro.title}
            </motion.h1>
            <motion.p variants={item} className="mt-5 max-w-[30ch] text-[clamp(20px,2.2vw,26px)] leading-snug text-ink-2">
              {intro.tagline}
            </motion.p>
            <motion.div variants={item} className="mt-8 max-w-xl border-t border-line-strong pt-4">
              <h2 className="text-[15px] font-semibold text-ink">{intro.what.heading}</h2>
              <p className="mt-2 text-[17px] leading-relaxed text-ink-2">{intro.what.body}</p>
            </motion.div>
          </div>
          <motion.div variants={item} className="rounded-[10px] border border-line bg-surface p-6">
            <TourChart />
          </motion.div>
        </div>

        <div className="mt-16 grid gap-10 md:grid-cols-2">
          {[intro.audience, intro.problem].map((s) => (
            <motion.section key={s.heading} variants={item} className="border-t border-line-strong pt-4">
              <h2 className="text-[15px] font-semibold text-ink">{s.heading}</h2>
              <p className="mt-2 max-w-[56ch] text-[17px] leading-relaxed text-ink-2">{s.body}</p>
            </motion.section>
          ))}
        </div>

        <motion.section variants={item} className="mt-16">
          <h2 className="text-[15px] font-semibold text-ink">{intro.steps.heading}</h2>
          <ol className="mt-4 grid border-y border-line-strong md:grid-cols-3">
            {intro.steps.items.map((s, i) => (
              <li key={s} className={i > 0 ? 'border-t border-line py-6 md:border-t-0 md:border-l md:pl-6' : 'py-6 md:pr-6'}>
                <div className="text-[17px] font-semibold text-pine tabular">{i + 1}</div>
                <p className="mt-3 text-[15.5px] leading-relaxed text-ink-2">{s}</p>
              </li>
            ))}
          </ol>
        </motion.section>

        <motion.section variants={item} className="mt-16">
          <h2 className="text-[15px] font-semibold text-ink">{tourDetail.compare.heading}</h2>
          <div className="mt-4 border-t border-line-strong">
            {tourDetail.compare.rows.map(([k, before, after]) => (
              <dl key={k} className="grid gap-x-8 gap-y-2 border-b border-line py-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.3fr)]">
                <dt className="text-[15.5px] font-semibold">{k}</dt>
                <dd className="text-[15.5px] text-muted">
                  <span className="font-semibold">Spreadsheet: </span>
                  {before}
                </dd>
                <dd className="text-[15.5px] text-ink">
                  <span className="font-semibold">Goldilocks: </span>
                  {after}
                </dd>
              </dl>
            ))}
          </div>
        </motion.section>

        <motion.section variants={item} className="mt-16">
          <h2 className="text-[15px] font-semibold text-ink">{tourDetail.proof.heading}</h2>
          <ul className="mt-4 grid gap-x-10 border-t border-line-strong md:grid-cols-2">
            {tourDetail.proof.items.map(([t, b]) => (
              <li key={t} className="border-b border-line py-4">
                <h3 className="text-[15.5px] font-semibold">{t}</h3>
                <p className="mt-1 max-w-[56ch] text-[15.5px] leading-relaxed text-ink-2">{b}</p>
              </li>
            ))}
          </ul>
        </motion.section>

        <motion.section variants={item} className="mt-12 flex gap-4 rounded-[10px] bg-sunken p-5 ring-1 ring-line-strong ring-inset sm:p-6">
          <FlaskConical size={20} className="mt-0.5 shrink-0 text-pine" aria-hidden />
          <div>
            <h2 className="text-[15px] font-semibold text-ink">{intro.demo.heading}</h2>
            <p className="mt-1 text-[15px] leading-relaxed text-ink-2">{intro.demo.body}</p>
          </div>
        </motion.section>

      </motion.main>

      <div className="sticky bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 py-3 md:px-10">
          <span className="hidden text-[13.5px] text-muted md:block">Seen enough? The sample workspace is one click away.</span>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Link
              to="/studies"
              className="press inline-flex h-11 items-center rounded-[10px] border border-brand-800 px-3 text-[14px] font-semibold text-brand-900 hover:bg-brand-50 sm:px-4"
            >
              <span className="whitespace-nowrap sm:hidden">See the sample</span>
              <span className="hidden whitespace-nowrap sm:inline">{intro.cta}</span>
            </Link>
            <PrimaryLink to="/start?plan=team">
              <span className="whitespace-nowrap">Start free trial</span> <ArrowRight size={15} />
            </PrimaryLink>
          </div>
        </div>
      </div>
      </div>
      <SiteFooter />
    </div>
  );
}
