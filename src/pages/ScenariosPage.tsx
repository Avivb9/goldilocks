import clsx from 'clsx';
import { Copy, FileText, Flag, GitCompareArrows, MoreHorizontal, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Button, Card, CardHeader, ConfirmModal, Delta, EmptyState, FieldError, Input, Label, Menu, Modal, PageHeader, Textarea } from '../components/ui';
import { FEATURE_NAME } from '../data/features';
import { simulate, type SimResult } from '../logic/choiceModel';
import { money, moneyCompact, num, pct, relChange, relativeTime } from '../logic/format';
import type { Scenario } from '../logic/types';
import { useBaseline, useStore } from '../store/useStore';

interface Row {
  label: string;
  get: (r: SimResult) => number;
  fmt: (v: number) => string;
  invert?: boolean;
  hint?: string;
  /** Already counted against the baseline, so a percentage change means nothing. */
  versusBase?: boolean;
}

const seats = (n: number | null | undefined) => (n == null ? 'Unlimited seats' : `${n} ${n === 1 ? 'seat' : 'seats'}`);

const ROWS: Row[] = [
  { label: 'New monthly revenue', get: (r) => r.mrr, fmt: (v) => money(v) },
  { label: 'New customers a month', get: (r) => r.customers, fmt: (v) => num(v) },
  { label: 'Trial conversion', get: (r) => r.conversion, fmt: (v) => pct(v), hint: 'Share of trials that turn into customers' },
  { label: 'Revenue per customer', get: (r) => r.arpa, fmt: (v) => money(v) },
  { label: 'Money left on the table', get: (r) => r.leftOnTable.mrr, fmt: (v) => money(v), invert: true, hint: 'Monthly revenue from customers who would pay 20% more' },
  { label: 'Moved to a cheaper plan', get: (r) => r.cannibalization.customers, fmt: (v) => num(v), versusBase: true, hint: 'Customers a month, compared with the baseline' },
  { label: 'Moved to a higher plan', get: (r) => r.upgrades, fmt: (v) => num(v), versusBase: true, hint: 'Customers a month, compared with the baseline' },
];

export function ScenariosPage() {
  const scenarios = useStore((s) => s.scenarios);
  const compareIds = useStore((s) => s.compareIds);
  const setCompareIds = useStore((s) => s.setCompareIds);
  const loadScenario = useStore((s) => s.loadScenario);
  const duplicateScenario = useStore((s) => s.duplicateScenario);
  const deleteScenario = useStore((s) => s.deleteScenario);
  const setBaseline = useStore((s) => s.setBaseline);
  const toast = useStore((s) => s.toast);
  const baseline = useBaseline();
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState<Scenario | null>(null);
  const [deleting, setDeleting] = useState<Scenario | null>(null);

  const baseResult = useMemo(() => simulate(baseline.tiers, baseline.assumptions), [baseline]);
  const results = useMemo(() => {
    const m = new Map<string, SimResult>();
    for (const s of scenarios) m.set(s.id, s.id === baseline.id ? baseResult : simulate(s.tiers, s.assumptions, undefined, baseResult.choices, baseline.tiers));
    return m;
  }, [scenarios, baseline, baseResult]);

  const compared = compareIds.map((id) => scenarios.find((s) => s.id === id)).filter((s): s is Scenario => !!s && s.id !== baseline.id);
  const columns = [baseline, ...compared];

  const toggleCompare = (id: string) => {
    if (id === baseline.id) return;
    if (compareIds.includes(id)) setCompareIds(compareIds.filter((x) => x !== id));
    else if (compared.length >= 3) toast('Compare up to 3 scenarios at a time. Deselect one first.', 'info');
    else setCompareIds([...compareIds.filter((x) => scenarios.some((s) => s.id === x)), id]);
  };

  const chartData = columns.map((s) => ({ id: s.id, name: s.name, mrr: results.get(s.id)?.mrr ?? 0, base: s.id === baseline.id }));

  return (
    <div>
      <PageHeader
        title="Scenarios"
        description="Pricing setups you saved in the lab. Pick up to three to compare with the baseline."
        actions={
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate('/lab')}>
            New scenario
          </Button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)] min-[87.5rem]:grid-cols-[360px_minmax(0,1fr)]">
        <Card pad={false} className="self-start">
          <div className="border-b border-line px-4 py-3 text-[13px] text-muted">
            {scenarios.length} {scenarios.length === 1 ? 'scenario' : 'scenarios'} · comparing {compared.length} of 3
          </div>
          <ul>
            {scenarios.map((s) => {
              const r = results.get(s.id)!;
              const isBase = s.id === baseline.id;
              const checked = isBase || compared.some((c) => c.id === s.id);
              return (
                <li key={s.id} className="flex items-start gap-3 border-b border-line/70 px-4 py-3 last:border-0">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-pine"
                    checked={checked}
                    disabled={isBase}
                    aria-label={`Compare ${s.name}`}
                    onChange={() => toggleCompare(s.id)}
                  />
                  <button className="min-w-0 flex-1 text-left" onClick={() => toggleCompare(s.id)}>
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-medium text-ink">{s.name}</span>
                      {isBase && <Badge tone="gray">Baseline</Badge>}
                    </div>
                    <div className="mt-0.5 text-[12px] text-muted tabular">
                      {s.tiers.map((t) => `${t.name}\u00a0${money(t.price)}`).join(' · ')}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] whitespace-nowrap tabular">
                      <span className="font-medium text-ink-2">{money(r.mrr)} a month</span>
                      {!isBase && <Delta value={relChange(r.mrr, baseResult.mrr)} />}
                      <span className="text-faint">{relativeTime(s.updatedAt)}</span>
                    </div>
                  </button>
                  <Menu
                    trigger={({ toggle }) => (
                      <button onClick={toggle} aria-label={`Actions for ${s.name}`} className="flex h-7 w-7 items-center justify-center rounded-[10px] text-muted hover:bg-sunken hover:text-ink">
                        <MoreHorizontal size={16} />
                      </button>
                    )}
                    items={[
                      { label: 'Open in Packaging lab', icon: <SlidersHorizontal size={14} />, onSelect: () => { loadScenario(s.id); navigate('/lab'); } },
                      { label: 'Generate memo', icon: <FileText size={14} />, onSelect: () => navigate(`/memos?new=1&scenario=${s.id}`) },
                      { label: 'Rename', icon: <Pencil size={14} />, onSelect: () => setRenaming(s) },
                      { label: 'Duplicate', icon: <Copy size={14} />, onSelect: () => { duplicateScenario(s.id); toast(`Duplicated "${s.name}"`); } },
                      ...(!isBase ? [{ label: 'Set as baseline', icon: <Flag size={14} />, onSelect: () => { setBaseline(s.id); toast(`"${s.name}" is now the baseline`); } }] : []),
                      'divider' as const,
                      {
                        label: 'Delete',
                        icon: <Trash2 size={14} />,
                        danger: true,
                        onSelect: () => (isBase ? toast('Set another scenario as baseline before deleting this one.', 'info') : setDeleting(s)),
                      },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="min-w-0 space-y-5">
          {compared.length === 0 ? (
            <Card>
              <EmptyState
                icon={<GitCompareArrows size={20} />}
                title="Pick scenarios to compare"
                body="Tick up to three scenarios in the list. Each one is compared with the baseline, line by line."
              />
            </Card>
          ) : (
            <>
              <Card pad={false} className="overflow-x-auto">
                <table className={clsx('w-full table-fixed text-[13px] tabular sm:min-w-[600px]', columns.length > 3 && 'min-w-[450px]')}>
                  <thead>
                    <tr className="border-b border-line">
                      <th className="sticky left-0 z-[1] w-[112px] bg-surface px-3 py-3.5 text-left align-top text-[12px] font-medium text-muted sm:w-52 sm:px-5">Metric</th>
                      {columns.map((s) => (
                        <th key={s.id} className={clsx('px-2 py-3.5 text-right align-top break-words sm:px-4', s.id === baseline.id && 'bg-sunken/60')}>
                          <div className="text-[13px] font-semibold text-ink">{s.name}</div>
                          <div className={clsx('text-[11.5px] font-normal text-muted', s.id !== baseline.id && 'max-sm:hidden')}>{s.id === baseline.id ? 'Baseline' : s.note || 'Scenario'}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ROWS.map((row) => {
                      const baseV = row.get(baseResult);
                      return (
                        <tr key={row.label} className="border-b border-line/70">
                          <td className="sticky left-0 z-[1] bg-surface px-3 py-3 sm:px-5">
                            <div className="text-ink-2">{row.label}</div>
                            {row.hint && <div className="text-[11px] text-faint">{row.hint}</div>}
                          </td>
                          {columns.map((s) => {
                            const v = row.get(results.get(s.id)!);
                            const isBase = s.id === baseline.id;
                            return (
                              <td key={s.id} className={clsx('px-2 py-3 text-right sm:px-4', isBase && 'bg-sunken/60')}>
                                <div className="font-medium text-ink">{isBase && row.versusBase ? '—' : row.fmt(v)}</div>
                                {!isBase && !row.versusBase && <Delta value={relChange(v, baseV)} invert={row.invert} />}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                    {[0, 1, 2].map((ti) => (
                      <tr key={ti} className="border-b border-line/70 last:border-0">
                        <td className="sticky left-0 z-[1] bg-surface px-3 py-3 text-ink-2 sm:px-5">{baseline.tiers[ti]?.name ?? `Plan ${ti + 1}`} plan</td>
                        {columns.map((s) => {
                          const t = s.tiers[ti];
                          const b = baseline.tiers[ti];
                          const added = t && b ? t.features.filter((f) => !b.features.includes(f)) : [];
                          const removed = t && b ? b.features.filter((f) => !t.features.includes(f)) : [];
                          const isBase = s.id === baseline.id;
                          return (
                            <td key={s.id} className={clsx('px-2 py-3 text-right text-[12.5px] break-words sm:px-4', isBase && 'bg-sunken/60')}>
                              <div className="font-medium text-ink">{money(t?.price)}</div>
                              <div className="text-muted">{seats(t?.seatLimit)}</div>
                              {!isBase && (
                                <div className="mt-0.5 flex flex-wrap justify-end gap-x-2">
                                  {b && t && t.price !== b.price && <span className="text-ink-2">{t.price > b.price ? '+' : ''}{money(t.price - b.price)}</span>}
                                  {b && t && t.seatLimit !== b.seatLimit && <span className="text-ink-2">was {seats(b.seatLimit)}</span>}
                                  {added.map((f) => <span key={f} className="text-brand-700">+{FEATURE_NAME[f]}</span>)}
                                  {removed.map((f) => <span key={f} className="text-dear-deep">−{FEATURE_NAME[f]}</span>)}
                                  {b && t && t.price === b.price && !added.length && !removed.length && t.seatLimit === b.seatLimit && <span className="text-faint">No change</span>}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px] min-[87.5rem]:grid-cols-[minmax(0,1fr)_300px]">
                <Card>
                  <CardHeader title="New monthly revenue by scenario" subtitle="From one month of trials" />
                  <div className="h-[220px]">
                    <ResponsiveContainer>
                      <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 52, left: 0, bottom: 0 }}>
                        <CartesianGrid horizontal={false} stroke="#e3eae6" />
                        <XAxis type="number" tickCount={4} tickFormatter={(v) => moneyCompact(v)} tick={{ fontSize: 11, fill: '#50635a' }} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 12, fill: '#2c4138' }} axisLine={{ stroke: '#b9c7bf' }} tickLine={false} interval={0} />
                        <Tooltip cursor={{ fill: '#eaf0ec' }} formatter={(v: number) => [money(v), 'New monthly revenue']} contentStyle={{ borderRadius: 8, border: '1px solid #d5ded9', fontSize: 12 }} />
                        <Bar dataKey="mrr" radius={[0, 4, 4, 0]} maxBarSize={28} isAnimationActive={false}>
                          {chartData.map((d) => (
                            <Cell key={d.id} fill={d.base ? '#b9c7bf' : '#14532d'} />
                          ))}
                          <LabelList dataKey="mrr" position="right" formatter={(v: number) => moneyCompact(v)} style={{ fontSize: 11, fill: '#2c4138', fontWeight: 600 }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                <Card>
                  <div>
                    <div className="text-[15px] font-semibold">Turn it into a recommendation</div>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted">
                      A memo with the reasons, the risks, a test plan and a rollout checklist, built on these numbers. Write it for:
                    </p>
                  </div>
                  <div className="mt-4 space-y-2">
                    {compared.map((s) => (
                      <Button key={s.id} className="w-full justify-start" icon={<FileText size={14} />} onClick={() => navigate(`/memos?new=1&scenario=${s.id}`)} aria-label={`Write a memo for ${s.name}`} title={s.name}>
                        <span className="truncate">{s.name}</span>
                      </Button>
                    ))}
                  </div>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>

      <RenameModal scenario={renaming} onClose={() => setRenaming(null)} />
      <ConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.name ?? ''}"?`}
        description="This can't be undone. Memos written from it keep their text."
        onConfirm={() => {
          if (!deleting) return;
          deleteScenario(deleting.id);
          toast(`Deleted "${deleting.name}"`);
        }}
      />
    </div>
  );
}

function RenameModal({ scenario, onClose }: { scenario: Scenario | null; onClose: () => void }) {
  const rename = useStore((s) => s.renameScenario);
  const scenarios = useStore((s) => s.scenarios);
  const toast = useStore((s) => s.toast);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [openFor, setOpenFor] = useState<string | null>(null);
  if (scenario && openFor !== scenario.id) {
    setOpenFor(scenario.id);
    setName(scenario.name);
    setNote(scenario.note);
  }
  if (!scenario && openFor) setOpenFor(null);
  const err = !name.trim()
    ? 'Name the scenario.'
    : scenarios.some((s) => s.id !== scenario?.id && s.name.toLowerCase() === name.trim().toLowerCase())
      ? 'Another scenario has this name.'
      : undefined;
  const save = () => {
    if (!scenario || err) return;
    rename(scenario.id, name.trim(), note.trim());
    toast('Scenario updated');
    onClose();
  };
  return (
    <Modal
      open={!!scenario}
      onClose={onClose}
      title="Rename scenario"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!!err} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="rn">Name</Label>
          <Input id="rn" value={name} invalid={!!err} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <FieldError>{err}</FieldError>
        </div>
        <div>
          <Label htmlFor="rnote">Note</Label>
          <Textarea id="rnote" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
