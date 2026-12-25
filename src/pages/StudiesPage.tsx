import { motion } from 'framer-motion';
import { ArrowRight, Copy, FlaskConical, MoreHorizontal, Pencil, Plus, Search, Trash2, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { hasSurvey, StatusBadge, studyHref } from '../components/study';
import { Avatar, Badge, Button, Card, ConfirmModal, EmptyState, Input, Menu, PageHeader, Progress, Segmented } from '../components/ui';
import { num, relativeTime } from '../logic/format';
import { studyMoney, studyRange } from '../logic/studyPrice';
import { ownerLabel } from '../lib/author';
import { computeTrimmed, MIN_ANSWERS } from '../logic/vanWestendorp';
import type { StudyStatus } from '../logic/types';
import { useStore } from '../store/useStore';

type Filter = 'all' | StudyStatus;

export function StudiesPage() {
  const studies = useStore((s) => s.studies);
  const scenarios = useStore((s) => s.scenarios);
  const memos = useStore((s) => s.memos);
  const duplicateStudy = useStore((s) => s.duplicateStudy);
  const deleteStudy = useStore((s) => s.deleteStudy);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [toDelete, setToDelete] = useState<string | null>(null);

  const rows = studies.filter(
    (s) => (filter === 'all' || s.status === filter) && s.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const done = studies.filter((s) => s.status === 'completed' && s.responses.length >= MIN_ANSWERS);
  // The person's own result always comes before the sample one.
  const completed = done.find((s) => !s.sample) ?? done[0];
  const headline = useMemo(() => {
    if (!completed) return null;
    const r = computeTrimmed(completed.responses);
    return { study: completed, r };
  }, [completed]);
  const own = studies.filter((s) => !s.sample);
  const totalResponses = own.reduce((s, x) => s + x.responses.length, 0);
  const deleting = studies.find((s) => s.id === toDelete);

  return (
    <div>
      <PageHeader
        eyebrow="Pricing research"
        title="Studies"
        description="Ask your buyers four price questions, then read the range they accept."
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => navigate('/studies/new')}>
            New study
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="sm:col-span-2">
          {headline ? (
            <Link to={`/studies/${headline.study.id}/analysis`} className="group block">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-muted">{headline.study.sample ? 'Sample result' : 'Latest result'} · {headline.study.name}</span>
                <ArrowRight size={15} className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-display text-[30px] leading-none text-ink tabular">
                  {headline.r.pmc === null ? 'No clear range' : studyRange(headline.study, headline.r)}
                </span>
                <span className="text-[13px] text-muted">accepted price range</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
                <Badge tone="green">Fewest objections {studyMoney(headline.study, headline.r.opp)}</Badge>
                <Badge tone="gray">Seen as normal {studyMoney(headline.study, headline.r.ipp)}</Badge>
                <Badge tone="gray">{num(headline.r.received)} answers</Badge>
              </div>
            </Link>
          ) : (
            <div className="text-[13px] text-muted">Once a study has {MIN_ANSWERS} answers and is closed, its price range shows here.</div>
          )}
        </Card>
        <Card>
          <div className="text-[12px] font-medium text-muted">Your answers</div>
          <div className="mt-2 text-[26px] font-semibold tracking-tight tabular">{num(totalResponses)}</div>
          <div className="mt-1 text-[12px] text-muted">{own.length ? `across ${num(own.length)} of your ${own.length === 1 ? 'study' : 'studies'}` : 'Sample answers are not counted'}</div>
        </Card>
        <Card>
          <div className="text-[12px] font-medium text-muted">Built from your studies</div>
          <div className="mt-2 flex items-baseline gap-4">
            <Link to="/scenarios" className="hover:text-brand-700">
              <span className="text-[26px] font-semibold tracking-tight tabular">{scenarios.length}</span>{' '}
              <span className="text-[12px] text-muted">{scenarios.length === 1 ? 'scenario' : 'scenarios'}</span>
            </Link>
            <Link to="/memos" className="hover:text-brand-700">
              <span className="text-[26px] font-semibold tracking-tight tabular">{memos.length}</span>{' '}
              <span className="text-[12px] text-muted">{memos.length === 1 ? 'memo' : 'memos'}</span>
            </Link>
          </div>
          <Link to="/lab" className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-brand-700 hover:text-brand-800">
            <TrendingUp size={13} /> Open Packaging lab
          </Link>
        </Card>
      </div>

      <Card pad={false}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <Segmented
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `All ${studies.length}` },
              { value: 'completed', label: 'Closed' },
              { value: 'fielding', label: 'Collecting' },
              { value: 'draft', label: 'Drafts' },
            ]}
          />
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
            <Input className="h-8 pl-8 text-[13px]" aria-label="Filter studies" placeholder="Filter studies" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={<FlaskConical size={20} />}
            title={q ? 'No studies match that filter' : 'No studies here yet'}
            body={q ? 'Try a different name, or clear the filter.' : 'Create a study to find the price range buyers accept.'}
            action={
              q ? (
                <Button onClick={() => setQ('')}>Clear filter</Button>
              ) : (
                <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate('/studies/new')}>
                  New study
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="text-left text-[12px] text-muted">
                  <th className="px-3 py-2.5 font-medium md:px-4">Study</th>
                  <th className="px-3 py-2.5 font-medium md:px-4">Status</th>
                  <th className="px-3 py-2.5 font-medium md:px-4">Answers</th>
                  <th className="hidden px-4 py-2.5 font-medium min-[85rem]:table-cell">Owner</th>
                  <th className="hidden px-4 py-2.5 font-medium lg:table-cell">Updated</th>
                  <th className="relative w-12 px-2 py-2.5 md:px-4">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s, i) => (
                  <motion.tr
                    key={s.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    onClick={() => navigate(studyHref(s))}
                    className="cursor-pointer border-t border-line transition-colors hover:bg-canvas"
                  >
                    <td className="px-3 py-3.5 md:px-4">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-ink">
                        <Link to={studyHref(s)} onClick={(e) => e.stopPropagation()} className="hover:underline">
                          {s.name}
                        </Link>
                        {s.sample && <Badge tone="gray">Sample</Badge>}
                      </div>
                      <div className="mt-0.5 hidden max-w-[190px] truncate text-[12px] text-muted lg:block xl:max-w-[360px]">{s.description}</div>
                    </td>
                    <td className="px-3 py-3.5 md:px-4">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="px-3 py-3.5 md:px-4">
                      {s.status === 'draft' ? (
                        <span className="text-[12.5px] text-faint">Target {num(s.targetResponses)}</span>
                      ) : (
                        <div className="w-16 lg:w-28 xl:w-36">
                          <div className="flex items-baseline justify-between text-[12.5px] tabular">
                            <span className="font-medium text-ink">{num(s.responses.length)}</span>
                            <span className="text-faint">{hasSurvey(s) ? `/ ${num(s.targetResponses)}` : 'imported'}</span>
                          </div>
                          {hasSurvey(s) && <Progress value={s.responses.length / s.targetResponses} className="mt-1 h-1.5" />}
                        </div>
                      )}
                    </td>
                    <td className="hidden px-4 py-3.5 min-[85rem]:table-cell">
                      <span className="flex items-center gap-2 text-ink-2">
                        <Avatar name={ownerLabel(s)} size={22} /> {ownerLabel(s)}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3.5 whitespace-nowrap text-muted lg:table-cell">{relativeTime(s.updatedAt)}</td>
                    <td className="px-2 py-3.5 md:px-4" onClick={(e) => e.stopPropagation()}>
                      <Menu
                        trigger={({ toggle }) => (
                          <button onClick={toggle} aria-label={`Actions for ${s.name}`} className="flex h-7 w-7 items-center justify-center rounded-[10px] text-muted hover:bg-sunken hover:text-ink">
                            <MoreHorizontal size={16} />
                          </button>
                        )}
                        items={[
                          { label: s.status === 'draft' ? 'Continue setup' : 'Open', icon: <ArrowRight size={14} />, onSelect: () => navigate(studyHref(s)) },
                          ...(s.status !== 'draft'
                            ? [
                                s.status === 'fielding'
                                  ? { label: 'Edit survey', icon: <Pencil size={14} />, onSelect: () => navigate(`/studies/new?draft=${s.id}&step=2`) }
                                  : { label: 'Edit details', icon: <Pencil size={14} />, onSelect: () => navigate(`/studies/new?draft=${s.id}`) },
                              ]
                            : []),
                          {
                            label: 'Duplicate as draft',
                            icon: <Copy size={14} />,
                            onSelect: () => {
                              duplicateStudy(s.id);
                              toast(`Duplicated "${s.name}" as a draft`);
                            },
                          },
                          'divider',
                          { label: 'Delete', icon: <Trash2 size={14} />, danger: true, onSelect: () => setToDelete(s.id) },
                        ]}
                      />
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmModal
        open={!!deleting}
        onClose={() => setToDelete(null)}
        title={`Delete "${deleting?.name ?? ''}"?`}
        description={`This removes the study and its ${num(deleting?.responses.length ?? 0)} answers. This can't be undone. Scenarios and memos that reference it keep their numbers.`}
        onConfirm={() => {
          if (!deleting) return;
          deleteStudy(deleting.id);
          toast(`Deleted "${deleting.name}"`);
        }}
      />
    </div>
  );
}
