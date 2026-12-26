import clsx from 'clsx';
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { FACT_LABEL, type Fact, type FactKind, type Line } from '../logic/recommendation';

/** What each label means, in the order they should be trusted. */
export const FACT_MEANING: Record<FactKind, string> = {
  measured: 'Counted from the answers.',
  estimated: 'Calculated from the answers and the numbers typed in.',
  entered: 'Typed in by hand.',
  assumed: 'A starting value nobody has checked yet.',
};

export function KindTag({ kind }: { kind: FactKind }) {
  return (
    <span className={clsx('inline-block rounded-[6px] px-1.5 py-0.5 text-[12px] leading-none font-semibold whitespace-nowrap', kind === 'assumed' ? 'border border-dashed border-ink/60 text-ink' : 'bg-sunken text-ink-2')}>
      {FACT_LABEL[kind]}
    </span>
  );
}

/** A number in a sentence. Opens a note that says what it is and where it came from. */
export function FactNumber({ fact }: { fact: Fact }) {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const wrap = useRef<HTMLSpanElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      wrap.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  // Numbers near the edge of the screen would push the note off it.
  useLayoutEffect(() => {
    if (!open || !note.current) return setShift(0);
    const box = note.current.getBoundingClientRect();
    const room = document.documentElement.clientWidth - 12;
    setShift(box.left < 12 ? 12 - box.left : box.right > room ? room - box.right : 0);
  }, [open]);

  return (
    <span ref={wrap} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        onBlur={(e) => {
          if (!wrap.current?.contains(e.relatedTarget as Node)) setOpen(false);
        }}
        className={clsx(
          'rounded-[4px] font-semibold text-ink tabular underline decoration-dotted decoration-1 underline-offset-4 transition-colors print:no-underline',
          open ? 'bg-ink text-white decoration-transparent' : 'decoration-ink/50 hover:bg-sunken',
        )}
      >
        {fact.display}
        <span className="sr-only">, where this number comes from</span>
      </button>
      {fact.kind === 'assumed' && <span className="ml-1 text-[0.82em] text-muted">(assumed)</span>}
      {open && (
        <span
          ref={note}
          id={id}
          role="status"
          className="absolute top-full left-1/2 z-40 mt-2 block w-[min(300px,calc(100vw-32px))] rounded-[10px] border border-line-strong bg-surface p-4 text-left text-[14px] leading-relaxed font-normal text-ink-2 shadow-pop no-print"
          style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
        >
          <span className="mb-1.5 flex flex-wrap items-center gap-2">
            <KindTag kind={fact.kind} />
            <span className="font-semibold text-ink">{fact.label}</span>
          </span>
          {fact.source}
        </span>
      )}
    </span>
  );
}

/** A sentence with its numbers traceable. */
export function FactLine({ line }: { line: Line }) {
  return (
    <>
      {line.map((x, i) => (
        <Fragment key={i}>{typeof x === 'string' ? x : <FactNumber fact={x} />}</Fragment>
      ))}
    </>
  );
}

const ORDER: FactKind[] = ['measured', 'estimated', 'entered', 'assumed'];

/** Every number on the page with its label and source, for people who check. */
export function FactTable({ facts }: { facts: Fact[] }) {
  return (
    <div className="space-y-7">
      {ORDER.map((kind) => {
        const rows = facts.filter((f) => f.kind === kind);
        if (!rows.length) return null;
        return (
          <section key={kind}>
            <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[14px] text-muted">
              <KindTag kind={kind} /> {FACT_MEANING[kind]}
            </h3>
            <dl className="mt-2.5 border-b border-line">
              {rows.map((f) => (
                <div key={f.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 border-t border-line py-2.5 text-[14px]">
                  <dt className="font-medium">{f.label}</dt>
                  <dd className="font-semibold tabular">{f.display}</dd>
                  <dd className="col-span-2 max-w-[78ch] leading-relaxed text-muted">{f.source}</dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
