import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button, FieldError, Input, Label } from '../../components/ui';
import { api, useCloud } from '../../lib/cloud';
import { rememberReturn } from '../../lib/returnTo';
import { plansFromPage, type PageRead, type PlansFound } from '../../logic/plansFromPage';
import type { Study } from '../../logic/types';

let asked: Promise<boolean> | null = null;
/** The reader needs a key and a spending limit on the server. Without them the field stays hidden. */
function useReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    asked ??= api<{ available: boolean }>('/api/plans').then(
      (r) => r.available === true,
      () => {
        asked = null;
        return false;
      },
    );
    void asked.then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, []);
  return on;
}

/** Fills in the plans from the address of a pricing page. Everything it finds can be corrected below. */
export function PageReader({ study, onFound }: { study: Study; onFound: (f: PlansFound) => void }) {
  const id = useId();
  const on = useReader();
  const { session, account } = useCloud();
  const here = useLocation().pathname;
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<{ site: string; found: PlansFound } | null>(null);
  if (!on) return null;

  if (!session || !account)
    return (
      <p className="mb-6 max-w-[64ch] text-[15px] leading-relaxed text-ink-2">
        Have a pricing page?{' '}
        <Link to="/start?plan=free" onClick={() => rememberReturn(here)} className="font-semibold text-pine underline underline-offset-4">
          Create a free account
        </Link>{' '}
        and its address fills this in. Or type your plans below.
      </p>
    );

  const read = async () => {
    if (!url.trim() || busy) {
      if (!url.trim()) setProblem('Enter the address of your pricing page.');
      return;
    }
    setBusy(true);
    setProblem(null);
    setDone(null);
    try {
      const page = await api<PageRead>('/api/plans', { url });
      const found = plansFromPage(page, study);
      if (!found.plans.length) setProblem(['No prices were found on that page. Type your plans in below.', ...found.notes].join(' '));
      else {
        setDone({ site: page.site, found });
        onFound(found);
      }
    } catch (e) {
      setProblem(e instanceof Error && !/failed to fetch|request failed/i.test(e.message) ? e.message : 'The page could not be read just now. Try again in a minute, or type your plans in below.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-7 border-b border-line pb-7">
      <Label htmlFor={`${id}-url`} hint="Optional">
        Address of your pricing page
      </Label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          id={`${id}-url`}
          type="text"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11 text-[15px]"
          placeholder="example.com/pricing"
          value={url}
          invalid={!!problem}
          aria-describedby={`${id}-says`}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            void read();
          }}
        />
        <Button type="button" variant="secondary" size="lg" loading={busy} onClick={() => void read()}>
          {busy ? 'Reading the page' : 'Fill in my plans'}
        </Button>
      </div>
      <div id={`${id}-says`} aria-live="polite" className="mt-2.5 max-w-[64ch] text-[14px] leading-relaxed text-muted">
        {problem ? (
          <FieldError>{problem}</FieldError>
        ) : done ? (
          <>
            <p className="font-semibold text-ink">
              Found {done.found.plans.length === 1 ? '1 plan' : `${done.found.plans.length} plans`} on {done.site}. Check them against your page: AI read it and can be wrong.
            </p>
            {done.found.notes.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
                {done.found.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </>
        ) : busy ? (
          'This takes up to a minute.'
        ) : (
          'AI reads the page and fills in plan names, prices and features. The page’s text goes to Anthropic, who run the model. Or type your plans below.'
        )}
      </div>
    </div>
  );
}
