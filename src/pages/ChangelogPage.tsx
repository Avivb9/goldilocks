import { TextPage } from './AboutPage';

const ENTRIES: { date: string; items: string[] }[] = [
  {
    date: 'December 2026',
    items: [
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
      'Accounts, live survey links and paid plans.',
    ],
  },
  {
    date: 'September 2026',
    items: ['First version: price studies, the packaging lab, scenarios and memos.'],
  },
];

export function ChangelogPage() {
  return (
    <TextPage title="Changelog" intro="What changed in Goldilocks, newest first.">
      {ENTRIES.map((e) => (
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
