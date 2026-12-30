import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, PageHeader } from '../components/ui';
import { FACT_MEANING } from '../components/facts';
import { NOT_OPEN, PROJECT_ANSWERS, PROJECT_PRICE, TEAM_PEOPLE, teamPrice } from '../data/pricing';
import { useSwitchedOn } from '../lib/switchedOn';
import { NEW_PROJECT, projectHref } from '../logic/project';
import { FACT_LABEL, type FactKind } from '../logic/recommendation';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useStore } from '../store/useStore';

const link = 'font-semibold text-pine underline underline-offset-4';

interface Entry {
  id: string;
  title: string;
  body: ReactNode[];
}

const KINDS: FactKind[] = ['measured', 'estimated', 'entered', 'assumed'];

const GUIDES: Entry[] = [
  {
    id: 'range',
    title: 'How the accepted range is worked out',
    body: [
      'Each person names four prices: too cheap to trust, a bargain, getting expensive, and too expensive to consider. This is the Van Westendorp method, published in 1976.',
      'For every price, Goldilocks counts how many people gave each answer. The range starts where “too cheap” meets “not cheap”, and ends where “too expensive” meets “not expensive”.',
      'The start price is where as many people say too cheap as say too expensive. That is the price the fewest object to. Research papers call it the optimal price point.',
      'Answers far from everyone else’s are left out and counted. You can put them back on the Range page and see what changes.',
      `Below ${MIN_ANSWERS} answers you can watch the range form, but Goldilocks does not recommend a price. The number is our own floor, not a guarantee. More answers, from people who could really buy, make the range steadier.`,
    ],
  },
  {
    id: 'recommendation',
    title: 'How the recommendation is written',
    body: [
      'It uses this project’s survey answers and the few numbers you add yourself. If you recommend an option from Packages, it also shows how that option compares with what you sell today.',
      'Every number is one of four kinds. Select a number on the page to see its kind and its source.',
      <dl key="kinds" className="border-t border-line">
        {KINDS.map((k) => (
          <div key={k} className="grid gap-x-6 gap-y-0.5 border-b border-line py-2.5 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <dt className="font-semibold text-ink">{FACT_LABEL[k]}</dt>
            <dd>{FACT_MEANING[k]}</dd>
          </div>
        ))}
      </dl>,
      'The test plan starts from how many new buyers you get in a month and how many of them buy. If a side by side test would take too long, it suggests one price at a time. The group sizes give 95% confidence and an 80% chance of seeing a real difference.',
    ],
  },
  {
    id: 'csv',
    title: 'Bring answers you already have',
    body: [
      'Upload a CSV with one row for each person and four price columns: too cheap, cheap, expensive and too expensive. Any column names work, because you can match them by hand. Company size is optional.',
      'Two more columns are optional: the features a person must have, and the ones they would pay extra for. Separate features with a comma or a semicolon. Packages uses them.',
      'The four prices in a row have to go up from left to right. Rows that don’t are listed with the reason, and left out.',
      'Prices are read as they are, in the project’s currency and billing period. Nothing is converted.',
    ],
  },
  {
    id: 'packages',
    title: 'What Packages can and can’t tell you',
    body: [
      'Packages runs on your own answers. Each person who answered becomes one buyer, with the prices they named and the company size they gave. They take the plan that is worth the most to them after paying for it, or they buy nothing.',
      'It compares two sets of plans. The result is a difference and always a range, like “4 to 11% more than today”. Survey answers can’t predict exact revenue, so it never shows one number.',
      'Where you have no data, it uses an assumption and says “Assumed” beside it. You can replace each one: how many users a typical company has, which company sizes buy from you, and what a feature is worth.',
      'Two things make the result much better: the real split between the plans you sell today, and answers about which features people must have and which they would pay extra for.',
    ],
  },
];

const SHARING: Entry = {
  id: 'share',
  title: 'Share a recommendation',
  body: [
    'Choose Share on the recommendation to get a link. Anyone with the link can read the page, see where each number comes from and comment on a line. They need no account. They can’t see single answers or open your project.',
    'Comments show up on your own recommendation, next to the line they are about. You can answer a comment, mark it done or delete it. Everyone with the link can read the comments.',
    'The shared page stays as it was when you shared it. After you change something, choose “Update the shared page”. “Stop sharing” closes the link for everyone.',
  ],
};

const TOGETHER: Entry = {
  id: 'together',
  title: 'Work on a project with other people',
  body: [
    `Choose “Invite people” at the top of a project and enter an email address. The person who invites needs the Team plan. The others need only a free account with that same address. One project has room for ${TEAM_PEOPLE} invited people.`,
    'Everyone in the project can change the survey, the plans and the recommendation, and changes reach the others by themselves. Only the person who made the project can invite people or delete it.',
    'If two people change the same thing at the same moment, one version is kept and Goldilocks says so. What you are only trying out in Packages stays on your own screen until you save it as an option.',
  ],
};

const PAYING: Entry = {
  id: 'paying',
  title: 'What is free, and what you pay for',
  body: [
    'The survey, the range, Packages, the recommended price and the reasons for it are free, for one live survey with up to 50 answers.',
    `For $${PROJECT_PRICE}, once, you open the rest of one project: what could go wrong, how to test the price, where every number comes from, and sharing, printing and editing. That project can then collect up to ${PROJECT_ANSWERS} answers, and it runs next to your free survey.`,
    `The Team plan opens every project, for ${teamPrice('monthly')}. You can pay for a project from its recommendation, or see everything under Settings, Billing.`,
  ],
};

const PAID_LATE: Entry = {
  id: 'paid-late',
  title: 'I paid, but the recommendation is still closed',
  body: ['A payment usually arrives within a minute. Load the page again before you do anything else, and check that you are signed in with the account you paid from. You don’t need to pay twice. If it is still closed after 10 minutes, write to hello@avivbraun.com with the email address you paid with.'],
};

const GONE: Entry = {
  id: 'gone-project',
  title: 'A project someone shared with me is gone',
  body: ['The person who made it may have deleted it, or taken you off it. Ask them for a new invite. Projects you made yourself are not affected.'],
};

const PROBLEMS: Entry[] = [
  {
    id: 'no-range',
    title: 'There are answers, but no range',
    body: [`The range needs ${MIN_ANSWERS} answers. If you have more than that and still see none, the answers disagree too much for the lines to cross. Check that everyone priced the same product, in the same currency and period.`],
  },
  {
    id: 'survey-closed',
    title: 'People say the survey is closed',
    body: ['The survey closes when it reaches its target or the number of answers it can collect, and when you close it. To collect more, open the project, choose Ask, then “Open the survey again”. The link stays the same.'],
  },
  {
    id: 'csv-skipped',
    title: 'Some rows in my file were skipped',
    body: ['Each skipped row shows its reason in the upload window. The usual ones are a missing price, text where a number should be, and prices that don’t go up from too cheap to too expensive.'],
  },
  {
    id: 'missing-work',
    title: 'My projects are not here',
    body: ['Without an account, projects are saved in the browser you made them in. Open that browser and sign in there, and they are copied to your account.'],
  },
];

function Entries({ items }: { items: Entry[] }) {
  return (
    <div className="border-t border-line-strong">
      {items.map((e) => (
        <section key={e.id} id={e.id} className="scroll-mt-6 border-b border-line py-7">
          <h3 className="font-display text-[22px] leading-tight">{e.title}</h3>
          <div className="mt-3 max-w-[64ch] space-y-3 text-[16px] leading-relaxed text-ink-2">
            {e.body.map((b, i) => (typeof b === 'string' ? <p key={i}>{b}</p> : b))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function HelpPage() {
  const on = useSwitchedOn();
  const guides = [...GUIDES, ...(on.sharing ? [SHARING] : []), ...(on.teams ? [TOGETHER] : []), ...(on.payments ? [PAYING] : on.notYet ? [{ id: 'paying', title: 'What it costs', body: [NOT_OPEN] }] : [])];
  const problems = [...PROBLEMS, ...(on.teams ? [GONE] : []), ...(on.payments ? [PAID_LATE] : [])];
  const setIntroOpen = useStore((s) => s.setIntroOpen);
  const setShortcutsOpen = useStore((s) => s.setShortcutsOpen);
  const go = (id: string) => {
    const el = document.getElementById(id);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    el?.querySelector('h3')?.setAttribute('tabindex', '-1');
    el?.querySelector('h3')?.focus({ preventScroll: true });
  };
  return (
    <div className="mx-auto max-w-[1040px]">
      <PageHeader title="Help" description="What each number means, and what to do when something looks wrong." />
      <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="min-w-0 space-y-12">
          <div>
            <h2 className="mb-4 text-[16px] font-semibold text-muted">How it works</h2>
            <Entries items={guides} />
          </div>
          <div>
            <h2 className="mb-4 text-[16px] font-semibold text-muted">When something looks wrong</h2>
            <Entries items={problems} />
          </div>
        </div>
        <aside className="order-first lg:order-none">
          <nav aria-label="Help topics" className="lg:sticky lg:top-6">
            <ul className="grid gap-x-8 border-t border-line sm:grid-cols-2 lg:grid-cols-1">
              {[...guides, ...problems].map((e) => (
                <li key={e.id} className="border-b border-line">
                  <button type="button" onClick={() => go(e.id)} className="flex min-h-11 w-full items-center py-2 text-left text-[15px] leading-snug text-ink-2 hover:text-ink hover:underline hover:underline-offset-4">
                    {e.title}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-2 lg:flex-col lg:items-start">
              <Button onClick={() => setIntroOpen(true)}>How a project works</Button>
              <Button onClick={() => setShortcutsOpen(true)}>Keyboard shortcuts</Button>
            </div>
          </nav>
        </aside>
      </div>
      <p className="mt-10 max-w-[64ch] text-[16px] leading-relaxed text-ink-2">
        Still stuck? Write to{' '}
        <a className={link} href="mailto:hello@avivbraun.com?subject=Goldilocks%20help">
          hello@avivbraun.com
        </a>
        . You can also look through the{' '}
        <Link className={link} to={projectHref('pro-q3', 'range')}>
          finished example
        </Link>
        ,{' '}
        <Link className={link} to={NEW_PROJECT}>
          start a project
        </Link>{' '}
        or read{' '}
        <Link className={link} to="/changelog">
          what changed lately
        </Link>
        .
      </p>
    </div>
  );
}
