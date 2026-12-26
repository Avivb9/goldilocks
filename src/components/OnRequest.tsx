import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

/** Depth that stays closed until someone asks for it. The button says what is inside. */
export function OnRequest({ title, note, children, start = false }: { title: string; note?: ReactNode; children: () => ReactNode; start?: boolean }) {
  const [open, setOpen] = useState(start);
  const id = useId();
  return (
    <section>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-14 w-full items-center justify-between gap-4 rounded-[10px] border border-line-strong bg-surface px-5 py-2.5 text-left hover:border-ink"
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
