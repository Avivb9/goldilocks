import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { MIN_ANSWERS } from '../logic/vanWestendorp';

/** Shared frame for the short text pages (About, Changelog). */
export function TextPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Goldilocks`;
    window.scrollTo(0, 0);
  }, [title]);
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[720px] flex-1 px-5 py-14 md:py-20">
        <h1 className="font-display text-[clamp(36px,5vw,52px)] leading-[1.05] font-bold text-ink">{title}</h1>
        <p className="mt-5 text-[18px] leading-relaxed text-ink-2">{intro}</p>
        <div className="mt-10 space-y-9">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

const h2 = 'font-display text-[22px] font-bold text-ink';
const p = 'mt-2 text-[16.5px] leading-relaxed text-ink-2';
const a = 'font-semibold text-ink underline underline-offset-4';

export function AboutPage() {
  return (
    <TextPage
      title="About Goldilocks"
      intro="Goldilocks helps you set a price using answers from your own buyers. You send four questions. You get the range of prices they accept, and a written recommendation you can edit."
    >
      <section>
        <h2 className={h2}>What you can count on</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[16.5px] leading-relaxed text-ink-2">
          <li>Sample data is always labeled, and it never mixes with your answers.</li>
          <li>Goldilocks does not recommend a price from fewer than {MIN_ANSWERS} answers.</li>
          <li>The method behind every result is one click away.</li>
        </ul>
      </section>
      <section>
        <h2 className={h2}>What it can’t tell you</h2>
        <p className={p}>
          A survey shows what people say about a price, not what they will do. Use the result to choose what to test, then test it with real buyers.
        </p>
      </section>
      <section>
        <h2 className={h2}>Who makes it</h2>
        <p className={p}>
          Goldilocks is made and run by{' '}
          <a className={a} href="https://avivbraun.com/?utm_source=goldilocks&utm_medium=product&utm_campaign=footer" target="_blank" rel="noreferrer">
            Aviv Braun
          </a>
          . Found a problem, or missing something? Write to{' '}
          <a className={a} href="mailto:hello@avivbraun.com?subject=Goldilocks">
            hello@avivbraun.com
          </a>
          .
        </p>
      </section>
      <p>
        <Link className={a} to="/studies/pro-q3/analysis">
          See a finished example
        </Link>
      </p>
    </TextPage>
  );
}
