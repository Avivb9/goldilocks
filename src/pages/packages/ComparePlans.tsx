import clsx from 'clsx';
import { Copy, FolderOpen, MoreHorizontal, PenLine, Tag, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, FieldError, Input, Label, Menu, Modal, Textarea } from '../../components/ui';
import { changesFrom, changeText, deleteOption, duplicateOption, MAX_COMPARE, openOption, planNotes, renameOption, sellOption, shareText, toggleCompare, verdictOf } from '../../logic/pack';
import { buyersFrom, comparePlans, type PackResult } from '../../logic/packModel';
import { projectHref } from '../../logic/project';
import type { Pack, PackOption, Plan, Study } from '../../logic/types';
import { useStore } from '../../store/useStore';
import { pricer, SpanBar, todayName, verdictText } from './parts';

/** The saved options next to today's plans, up to three at a time. */
export function ComparePlans({ study, pack }: { study: Study; pack: Pack }) {
  const updatePack = useStore((s) => s.updatePack);
  const toast = useStore((s) => s.toast);
  const trim = useStore((s) => s.settings.defaults.trimOutliers);
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState<PackOption | null>(null);
  const m = useMemo(() => pricer(study), [study]);
  const answers = buyersFrom(study.responses, trim);
  const compared = pack.options.filter((o) => pack.compare.includes(o.id));
  const results = useMemo(() => compared.map((o) => ({ option: o, result: comparePlans(answers, pack, o.plans), changes: changesFrom(pack, o.plans, m) })), [answers, compared.map((o) => o.id + o.updatedAt).join(), pack, m]); // eslint-disable-line react-hooks/exhaustive-deps
  const todayRoom = useMemo(() => comparePlans(answers, pack, pack.today).room, [answers, pack]);
  const full = pack.compare.length >= MAX_COMPARE;
  const then = todayName(pack);

  const change = (fn: (p: Pack) => Pack) => updatePack(study.id, (p) => (p ? fn(p) : p));
  const withUndo = (fn: (p: Pack) => Pack, message: string) => {
    const before = pack;
    change(fn);
    toast(message, 'info', { label: 'Undo', run: () => updatePack(study.id, () => before) });
  };
  const open = (o: PackOption) => {
    change((p) => openOption(p, o.id));
    navigate(projectHref(study.id, 'packages'));
  };
  const recommend = (o: PackOption) => {
    if (pack.chosen === o.id) return change(({ chosen: _, ...p }) => p);
    change((p) => ({ ...p, chosen: o.id }));
    toast(`“${o.name}” is now in the recommendation.`, 'success', { label: 'See it', href: projectHref(study.id, 'recommendation') });
  };

  const ranked = results.filter((r) => r.result.revenue).sort((a, b) => b.result.revenue!.mid - a.result.revenue!.mid);
  const best = ranked[0];
  const close = best && ranked[1] && ranked[1].result.revenue!.high > best.result.revenue!.low;
  const title = !best
    ? 'Pick options to compare'
    : verdictOf(best.result.revenue!) !== 'more'
      ? `No option clearly beats ${pack.unsold ? 'your first idea' : 'today'}`
      : close
        ? `“${best.option.name}” leads, but it’s close`
        : `“${best.option.name}” looks strongest`;

  return (
    <div>
      <header className="max-w-[760px]">
        <h1 className="font-display text-[clamp(28px,3.1vw,42px)] leading-[1.1] tracking-[-0.03em]">{title}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-2">Every option is compared with {pack.unsold ? 'your first idea' : 'what you sell today'}, using the same buyers. Where two ranges overlap, the difference may be chance.</p>
      </header>

      <section aria-labelledby="options-list" className="mt-8">
        <h2 id="options-list" className="font-display text-[22px] leading-tight">
          Your options
        </h2>
        <p className="mt-1 text-[14px] text-muted">
          Tick up to {MAX_COMPARE}. {pack.compare.length} of {MAX_COMPARE} picked.
        </p>
        <ul className="mt-3 border-b border-line">
          {pack.options.map((o) => {
            const on = pack.compare.includes(o.id);
            return (
              <li key={o.id} className="flex min-h-14 items-center gap-3 border-t border-line py-2">
                <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={on} disabled={!on && full} onChange={() => change((p) => toggleCompare(p, o.id))} className="h-5 w-5 shrink-0 accent-pine" />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold break-words">{o.name}</span>
                    {o.note && <span className="block text-[14px] leading-snug text-muted">{o.note}</span>}
                    {pack.chosen === o.id && (
                      <span className="mt-1 block sm:hidden">
                        <Badge tone="green">Recommended</Badge>
                      </span>
                    )}
                  </span>
                </label>
                {pack.chosen === o.id && (
                  <span className="hidden sm:block">
                    <Badge tone="green">Recommended</Badge>
                  </span>
                )}
                <Button className="h-10 max-sm:hidden" onClick={() => open(o)}>
                  Open
                </Button>
                <Menu
                  trigger={({ toggle, open: isOpen }) => (
                    <button type="button" onClick={toggle} aria-expanded={isOpen} aria-label={`More actions for ${o.name}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-muted hover:bg-sunken hover:text-ink">
                      <MoreHorizontal size={18} />
                    </button>
                  )}
                  width="w-64"
                  items={[
                    { label: 'Open', icon: <FolderOpen size={14} />, onSelect: () => open(o) },
                    { label: 'Rename', icon: <PenLine size={14} />, onSelect: () => setRenaming(o) },
                    { label: 'Duplicate', icon: <Copy size={14} />, onSelect: () => change((p) => duplicateOption(p, o.id)) },
                    { label: 'We sell this now', icon: <Tag size={14} />, onSelect: () => withUndo((p) => sellOption(p, o.id), `“${o.name}” is now what you sell today. The plans before it are kept as an option.`) },
                    'divider',
                    { label: 'Delete', icon: <Trash2 size={14} />, danger: true, onSelect: () => withUndo((p) => deleteOption(p, o.id), `Deleted “${o.name}”.`) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      </section>

      {results.length > 0 && (
        <section aria-labelledby="options-table" className="mt-10">
          <h2 id="options-table" className="font-display text-[22px] leading-tight">
            Next to each other
          </h2>
          <CompareTable pack={pack} study={study} rows={results} m={m} then={then} todayRoom={todayRoom} onRecommend={recommend} onOpen={open} />
        </section>
      )}

      <RenameOption
        option={renaming}
        onClose={() => setRenaming(null)}
        onSave={(id, name, note) => {
          change((p) => renameOption(p, id, name, note));
          setRenaming(null);
        }}
      />
    </div>
  );
}

function CompareTable({ pack, rows, m, then, todayRoom, onRecommend, onOpen }: { pack: Pack; study: Study; rows: { option: PackOption; result: PackResult; changes: { text: string }[] }[]; m: (v: number) => string; then: string; todayRoom: number; onRecommend: (o: PackOption) => void; onOpen: (o: PackOption) => void }) {
  const cell = 'border-t border-line py-3 pr-5 align-top text-[15px]';
  const head = clsx(cell, 'w-[150px] min-w-[120px] text-left text-[14px] font-medium text-muted');
  const far = Math.max(0.1, ...rows.map((r) => (r.result.revenue ? Math.max(Math.abs(r.result.revenue.low), Math.abs(r.result.revenue.high)) : 0)));
  const about = (v: number) => `About ${Math.round(v * 100)}%`;
  const base = rows[0].result;
  const paid = (v: number) => m(v < 10 ? Math.round(v * 100) / 100 : Math.round(v));
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const some = (v: number) => (v < 0.005 ? 'Almost none' : about(v));
  type Row = (typeof rows)[number];
  const planList = (plans: Plan[], notes: boolean) => (
    <ul className="space-y-1.5">
      {plans.map((p) => {
        const n = notes ? planNotes(pack, p, m) : [];
        return (
          <li key={p.id}>
            <span className="flex items-baseline justify-between gap-3">
              <span className={clsx(n.length > 0 && 'font-semibold')}>{p.name}</span>
              <span className={clsx('tabular', n.length > 0 && 'font-semibold')}>{m(p.price)}</span>
            </span>
            {n.length > 0 && <span className="block text-[13px] leading-snug text-muted">{n.join(' · ')}</span>}
          </li>
        );
      })}
    </ul>
  );
  const revenue = (r: Row) =>
    r.result.revenue ? (
      <>
        <span className="block font-semibold tabular">{changeText(r.result.revenue)}</span>
        <span className="mt-2 mb-1.5 block">
          <SpanBar span={r.result.revenue} scale={far} size="sm" />
        </span>
        <span className="text-[14px] text-muted">{verdictText(r.result.revenue)}</span>
      </>
    ) : (
      'Nothing to compare with'
    );
  const changed = (r: Row) =>
    r.changes.length ? (
      <ul className="list-disc space-y-1 pl-4 text-[14px]">
        {r.changes.map((c) => (
          <li key={c.text}>{c.text}</li>
        ))}
      </ul>
    ) : (
      'Nothing'
    );
  const buttons = (r: Row) => (
    <span className="flex flex-wrap gap-2">
      <Button variant={pack.chosen === r.option.id ? 'secondary' : 'primary'} aria-pressed={pack.chosen === r.option.id} onClick={() => onRecommend(r.option)}>
        {pack.chosen === r.option.id ? 'Take out of recommendation' : 'Recommend this'}
      </Button>
      <Button onClick={() => onOpen(r.option)}>Open</Button>
    </span>
  );
  // `today` is null where there is nothing to say about today's plans.
  const lines: { label: string; today: string | null; each: (r: Row) => string }[] = [
    { label: 'Buyers who leave', today: null, each: (r) => cap(shareText(r.result.leave)) },
    { label: 'New buyers', today: null, each: (r) => cap(shareText(r.result.join)) },
    { label: 'Buyers who take a plan', today: about(1 - base.noneToday), each: (r) => about(1 - r.result.noneThen) },
    ...(pack.market.perSeat ? [] : [{ label: 'A customer pays', today: base.paidToday ? `About ${paid(base.paidToday)}` : 'Nobody buys', each: (r: Row) => (r.result.paidThen ? `About ${paid(r.result.paidThen)}` : 'Nobody buys') }]),
    ...(pack.today.length > 1
      ? [
          { label: 'Move to a dearer plan', today: null, each: (r: Row) => some(r.result.moveUp) },
          { label: 'Move to a cheaper plan', today: null, each: (r: Row) => some(r.result.moveDown) },
        ]
      : []),
    { label: 'Would pay 20% more', today: about(todayRoom), each: (r) => about(r.result.room) },
  ];
  const line = (label: string, today: ReactNode, each: (r: Row) => ReactNode) => (
    <tr key={label}>
      <th scope="row" className={head}>
        {label}
      </th>
      <td className={cell}>{today}</td>
      {rows.map((r) => (
        <td key={r.option.id} className={cell}>
          {each(r)}
        </td>
      ))}
    </tr>
  );
  return (
    <>
      {/* A small screen gets one block for each option, a wide one the table. */}
      <div className="mt-4 space-y-4 lg:hidden">
        {rows.map((r) => (
          <section key={r.option.id} aria-label={r.option.name} className="rounded-[10px] border border-line bg-surface p-5">
            <h3 className="text-[17px] leading-snug font-semibold">{r.option.name}</h3>
            <div className="mt-3 text-[15px]">
              <p className="mb-1 text-[14px] text-muted">Revenue from new buyers</p>
              {revenue(r)}
            </div>
            <dl className="mt-4 text-[15px]">
              {lines.map((l) => (
                <div key={l.label} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5">
                  <dt className="text-[14px] text-muted">{l.label}</dt>
                  <dd className="text-right">
                    {l.each(r)}
                    {l.today && (
                      <span className="block text-[13px] text-muted">
                        {then}: {l.today.toLowerCase()}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-line py-3 text-[15px]">{planList(r.option.plans, true)}</div>
            <div className="border-t border-line pt-3 pb-4 text-[15px]">
              <p className="mb-1 text-[14px] text-muted">What changes</p>
              {changed(r)}
            </div>
            {buttons(r)}
          </section>
        ))}
      </div>
      <div className="mt-3 hidden overflow-x-auto lg:block" tabIndex={0} role="region" aria-label="Options next to each other">
        <table className="w-full table-fixed border-collapse" style={{ minWidth: 330 + rows.length * 230 }}>
          <thead>
            <tr>
              <td className="w-[150px]" />
              <th scope="col" className="w-[190px] py-3 pr-5 text-left align-bottom text-[16px] font-semibold">
                {then}
              </th>
              {rows.map((r) => (
                <th key={r.option.id} scope="col" className="py-3 pr-5 text-left align-bottom text-[16px] font-semibold">
                  {r.option.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {line('Revenue from new buyers', 'Your starting point', revenue)}
            {lines.map((l) => line(l.label, l.today ?? 'None', l.each))}
            {line('Plans', planList(pack.today, false), (r) => planList(r.option.plans, true))}
            {line('What changes', 'Nothing', changed)}
            {line('', '', buttons)}
          </tbody>
        </table>
      </div>
    </>
  );
}

function RenameOption({ option, onClose, onSave }: { option: PackOption | null; onClose: () => void; onSave: (id: string, name: string, note: string) => void }) {
  return (
    <Modal open={!!option} onClose={onClose} title="Rename this option" width="max-w-md">
      {option && <RenameForm key={option.id} option={option} onClose={onClose} onSave={onSave} />}
    </Modal>
  );
}

function RenameForm({ option, onClose, onSave }: { option: PackOption; onClose: () => void; onSave: (id: string, name: string, note: string) => void }) {
  const [name, setName] = useState(option.name);
  const [note, setNote] = useState(option.note);
  const bad = !name.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!bad) onSave(option.id, name.trim(), note);
      }}
    >
      <Label htmlFor="rename-option">Name</Label>
      <Input id="rename-option" autoFocus className="h-10 text-[15px]" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <FieldError>{bad ? 'Give the option a name.' : undefined}</FieldError>
      <div className="mt-4">
        <Label htmlFor="rename-note" hint="Optional">
          What is the idea?
        </Label>
        <Textarea id="rename-note" rows={2} className="text-[15px]" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={bad}>
          Save
        </Button>
      </div>
    </form>
  );
}

/** Before the first option is saved. */
export function NoOptions({ study }: { study: Study }) {
  return (
    <div className="max-w-[620px]">
      <h1 className="font-display text-[clamp(28px,3.1vw,42px)] leading-[1.1] tracking-[-0.03em]">No options saved yet</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-ink-2">Change a price or a plan, then save it as an option. Here you put up to {MAX_COMPARE} of them next to each other and see which one brings in more, and who leaves.</p>
      <div className="mt-6 flex flex-wrap items-center gap-5">
        <Link to={projectHref(study.id, 'packages')} className="press inline-flex h-11 items-center rounded-[10px] bg-pine px-5 text-[15px] font-semibold text-white hover:bg-pine-deep">
          Try a change
        </Link>
        {!study.sample && (
          <Link to="/projects/pro-q3/packages?view=compare" className="font-semibold text-pine underline underline-offset-4">
            See it filled in
          </Link>
        )}
      </div>
    </div>
  );
}
