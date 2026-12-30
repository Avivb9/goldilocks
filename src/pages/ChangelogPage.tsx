import { useSwitchedOn, type SwitchedOn } from '../lib/switchedOn';
import { TextPage } from './AboutPage';

const entries = (on: SwitchedOn): { date: string; items: string[] }[] => [
  {
    date: 'December 2026',
    items: [
      on.notYet
        ? 'New prices: $49 once for one project, or Team for $79 a month. Payments are not open yet, so every project gets the full recommendation at no cost.'
        : 'New prices: $49 once for one project, or Team for $79 a month. The survey, the range, the price and the reasons are free. Projects you started before this keep everything.',
      ...(on.teams ? ['Invite people to a project and work on it together. Everyone sees the same answers, plans and recommendation. The people you invite need only a free account.'] : []),
      ...(on.sharing
        ? [
            'Share a recommendation with a link. Anyone who has it can read the page, see where each number comes from and comment on a line, without an account.',
            'Comments show up on your own recommendation, next to the line they are about.',
          ]
        : []),
      'A recommendation with several plans prints on one sheet.',
      'Packages now uses your own plans and your own survey answers. Until now it ran on an example market of simulated buyers.',
      'Try one change to a price, a limit or a feature, and see the difference as a range. Save it as an option and compare up to three.',
      'Every input in Packages says whether it was measured, estimated or assumed, and you can replace the assumed ones.',
      'A CSV file can bring two more answers for each person: the features they must have and the ones they would pay extra for.',
      'The recommendation can propose one of your options, and shows today and the new plans side by side.',
      'Removed the lead count, trial rate and yearly discount from Packages. They described the example market, not yours.',
      'Pages open faster, because each one loads only what it needs.',
      'Everything about one price now lives in one project with four stages: Ask, Range, Packages and Recommendation.',
      'A survey needs three things: the product, one line about it and the currency. Everything else has a default you can change.',
      'The recommendation is one page, and every number on it shows whether it was measured, estimated, typed in or assumed. It uses your survey answers only.',
      'Signing up needs an email and a password, nothing else.',
      'The finished example has its own place, apart from your projects.',
      'A new look on every screen, and a shorter home page. The longer explanation moved to the product tour.',
      'On a phone, all five sections fit in the menu without scrolling sideways.',
      'A result now opens with the answer in one sentence. The curves and price points are under “Show the method”.',
      'Goldilocks waits for 50 answers before it recommends a price.',
      'Simulated answers and real answers can no longer end up together. If you had imported your own answers into a sample, they moved to a project of their own.',
      'You can import a CSV straight into a new project, without a survey link.',
      'A survey can now aim for up to 5,000 answers.',
      'Removed team invites, memo links and seat counts, because they did not work yet.',
      'Accounts and live survey links.',
    ],
  },
  {
    date: 'September 2026',
    items: ['First version: price studies, the packaging lab, scenarios and memos.'],
  },
];

export function ChangelogPage() {
  const on = useSwitchedOn();
  return (
    <TextPage title="Changelog" intro="What changed in Goldilocks, newest first.">
      {entries(on).map((e) => (
        <section key={e.date} className="border-t border-line-strong pt-5">
          <h2 className="font-display text-[22px] font-bold text-ink">{e.date}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[16.5px] leading-relaxed text-ink-2">
            {e.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </section>
      ))}
    </TextPage>
  );
}
