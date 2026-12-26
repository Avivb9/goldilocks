import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/**
 * Depth that stays closed until someone asks for it. The button says what is inside.
 * A link elsewhere on the page can ask too: each time "asked" goes up, it opens and takes the focus.
 */
export function OnRequest({ title, note, children, start = false, asked = 0 }: { title: string; note?: ReactNode; children: () => ReactNode; start?: boolean; asked?: number }) {
  const [open, setOpen] = useState(start);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!asked) return;
    setOpen(true);
    // The page only gets long enough to scroll to it once the content is there.
    const t = setTimeout(() => {
      button.current?.focus({ preventScroll: true });
      button.current?.scrollIntoView({ block: 'start' });
    }, 30);
    return () => clearTimeout(t);
  }, [asked]);
  return (
    <section>
      <h2>
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-14 w-full scroll-mt-6 items-center justify-between gap-4 rounded-[10px] border border-line-strong bg-surface px-5 py-2.5 text-left hover:border-ink"
        >
          <span className="min-w-0">
            <span className="block text-[16px] font-semibold">{title}</span>
            {note && <span className="block text-[14px] leading-snug text-muted">{note}</span>}
          </span>
          <ChevronDown size={18} className={clsx('shrink-0 transition-transform duration-200', open && 'rotate-180')} aria-hidden />
        </button>
      </h2>
      <div id={id} hidden={!open} className="pt-6 pb-8">
        {open && children()}
      </div>
    </section>
  );
}
