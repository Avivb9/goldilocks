import clsx from 'clsx';
import { NOT_OPEN, planName, plansNow, PROJECT_ANSWERS, PROJECT_PRICE, teamPrice } from '../data/pricing';
import { NEEDS, useAbility } from '../lib/abilities';
import { openPortal, useCloud, type Account } from '../lib/cloud';
import { usePayments, useTeamStep } from '../lib/payments';
import { problemText } from '../lib/problem';
import { ACTIVE_STUDY_LIMIT, ANSWER_LIMIT, takesRoom } from '../lib/surveys';
import { useSwitchedOn } from '../lib/switchedOn';
import { Bell, Check, CreditCard, SlidersHorizontal, User, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { TeamAction } from '../components/TeamAction';
import { PayButton } from '../components/UnlockPanel';
import { Avatar, Badge, Button, Card, CardHeader, ConfirmModal, FieldError, Input, Label, PageHeader, Progress, Select, Switch } from '../components/ui';
import { num, shortDate } from '../logic/format';
import { projectHref } from '../logic/project';
import type { BillingPeriod, Currency } from '../logic/types';
import { isLocked, planSummary, subscribed } from '../logic/unlock';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useStore, type Settings } from '../store/useStore';

const TABS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'workspace', label: 'Workspace', icon: Users },
  { id: 'defaults', label: 'Defaults', icon: SlidersHorizontal },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'billing', label: 'Billing', icon: CreditCard },
];

export function SettingsPage() {
  const { tab = 'profile' } = useParams();
  const navigate = useNavigate();
  const valid = TABS.some((t) => t.id === tab);
  // On a phone the tabs are one row that scrolls: bring the open one into view.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const open = row.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row.current && open) row.current.scrollLeft = open.offsetLeft - row.current.offsetLeft - 20;
  }, [tab]);
  return (
    <div>
      <PageHeader title="Settings" description="Your profile, plan and how Goldilocks behaves." />
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <nav ref={row} aria-label="Settings" className="flex gap-1 overflow-x-auto md:flex-col">
          {TABS.map((t) => (
            <NavLink
              key={t.id}
              to={`/settings/${t.id}`}
              className={({ isActive }) =>
                clsx(
                  'flex shrink-0 items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] font-medium',
                  isActive ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:bg-sunken hover:text-ink',
                )
              }
            >
              <t.icon size={15} /> {t.label}
            </NavLink>
          ))}
        </nav>
        <div className="min-w-0 max-w-3xl">
          {!valid && (
            <Card>
              <p className="text-[13px] text-muted">That settings page doesn't exist.</p>
              <Button className="mt-3" onClick={() => navigate('/settings/profile')}>
                Go to Profile
              </Button>
            </Card>
          )}
          {tab === 'profile' && <ProfileTab />}
          {tab === 'workspace' && <WorkspaceTab />}
          {tab === 'defaults' && <DefaultsTab />}
          {tab === 'notifications' && <NotificationsTab />}
          {tab === 'billing' && <BillingTab />}
        </div>
      </div>
    </div>
  );
}

function ProfileTab() {
  const profile = useStore((s) => s.settings.profile);
  const update = useStore((s) => s.updateSettings);
  const toast = useStore((s) => s.toast);
  const [form, setForm] = useState(profile);
  const [touched, setTouched] = useState(false);
  const errors = {
    name: form.name.trim().length < 2 ? 'Enter your full name.' : undefined,
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(profile);
  const save = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    update('profile', form);
    toast('Profile saved');
  };
  return (
    <Card className="p-6">
      <CardHeader title="Profile" subtitle="The name that signs your recommendations." />
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={form.name || 'A'} size={56} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="pname">Full name</Label>
          <Input id="pname" value={form.name} invalid={touched && !!errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <FieldError>{touched ? errors.name : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="ptitle" hint="Optional">Role</Label>
          <Input id="ptitle" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="ghost" disabled={!dirty} onClick={() => setForm(profile)}>
          Discard
        </Button>
        <Button variant="primary" disabled={!dirty} onClick={save}>
          Save changes
        </Button>
      </div>
    </Card>
  );
}

function WorkspaceTab() {
  const resetSampleData = useStore((s) => s.resetSampleData);
  const toast = useStore((s) => s.toast);
  const [resetOpen, setResetOpen] = useState(false);
  return (
    <>
      <Card className="p-6">
        <CardHeader title="Example" subtitle="Puts the example back as it was. Your own projects and settings stay." />
        <Button onClick={() => setResetOpen(true)}>Restore the example</Button>
      </Card>
      <ConfirmModal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        danger={false}
        title="Restore the example?"
        description="Any changes you made to the example are undone. Your own projects and settings stay."
        confirmLabel="Restore"
        onConfirm={() => {
          resetSampleData();
          toast('Example restored');
        }}
      />
    </>
  );
}

function DefaultsTab() {
  const defaults = useStore((s) => s.settings.defaults);
  const update = useStore((s) => s.updateSettings);
  const toast = useStore((s) => s.toast);
  const [form, setForm] = useState(defaults);
  const bad = !(form.targetResponses >= 50 && form.targetResponses <= 5000);
  return (
    <Card className="p-6">
      <CardHeader title="Defaults" subtitle="Used for every new project." />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="dcur">Currency</Label>
          <Select id="dcur" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as Currency })}>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="dbill">Billing period</Label>
          <Select id="dbill" value={form.billing} onChange={(e) => setForm({ ...form, billing: e.target.value as BillingPeriod })}>
            <option value="monthly">Monthly</option>
            <option value="annual">Annual</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="dtarget" hint="50 to 5,000">
            Target answers
          </Label>
          <Input id="dtarget" type="number" value={form.targetResponses || ''} invalid={bad} onChange={(e) => setForm({ ...form, targetResponses: Number(e.target.value) })} />
          <FieldError>{bad ? 'Choose between 50 and 5,000.' : undefined}</FieldError>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2.5 pb-2 text-[13px] text-ink-2">
            <Switch checked={form.trimOutliers} onChange={(v) => setForm({ ...form, trimOutliers: v })} label="Ignore extreme answers by default" />
            Ignore extreme answers by default
          </label>
        </div>
      </div>
      <div className="mt-6 flex justify-end border-t border-line pt-4">
        <Button
          variant="primary"
          disabled={bad || JSON.stringify(form) === JSON.stringify(defaults)}
          onClick={() => {
            update('defaults', form);
            toast('Defaults saved');
          }}
        >
          Save defaults
        </Button>
      </div>
    </Card>
  );
}

function NotificationsTab() {
  const canShare = useAbility(NEEDS.sharing);
  const n = useStore((s) => s.settings.notifications);
  const update = useStore((s) => s.updateSettings);
  const toast = useStore((s) => s.toast);
  const rows: [keyof Settings['notifications'], string, string][] = [
    ['milestones', 'Survey progress', 'When a survey reaches half of its target'],
    ['completed', 'Survey finished', 'When a survey reaches its target'],
    ...(canShare ? ([['comments', 'Comments', 'When someone comments on a recommendation you shared']] as [keyof Settings['notifications'], string, string][]) : []),
  ];
  const set = (k: keyof Settings['notifications'], v: boolean) => {
    update('notifications', { [k]: v });
    toast('Notification preferences updated');
  };
  return (
    <div className="space-y-5">
      <Card className="p-6">
        <CardHeader title="What to notify me about" />
        <div className="divide-y divide-line">
          {rows.map(([k, title, desc]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-3">
              <div>
                <div className="text-[13.5px] font-medium">{title}</div>
                <div className="text-[12.5px] text-muted">{desc}</div>
              </div>
              <Switch checked={n[k] ?? true} onChange={(v) => set(k, v)} label={title} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

const link = 'font-semibold text-pine underline underline-offset-4';

/** What the plan costs, or until when it is free. */
function priceOf(a: Account): string {
  const running = a.status === 'trialing' && !a.trialExpired;
  if (subscribed(a)) {
    if (a.plan !== 'team') return 'This plan is no longer sold. Yours keeps working.';
    if (running && a.cancelAtPeriodEnd) return `Free until ${shortDate(a.trialEndsAt ?? '')}. You cancelled, so nothing is charged after that.`;
    return running ? `Free until ${shortDate(a.trialEndsAt ?? '')}, then ${teamPrice(a.billing)}.` : `${teamPrice(a.billing)}.`;
  }
  return running ? `Free until ${shortDate(a.trialEndsAt ?? '')}. There is no card on file, so nothing is charged after that.` : 'Free for as long as you like.';
}

function BillingTab() {
  const on = useSwitchedOn();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const studies = useStore((s) => s.studies);
  const { session, account } = useCloud();
  const sales = usePayments();
  const step = useTeamStep();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!session || !account) {
    return (
      <Card className="p-6">
        <CardHeader title="Plan and billing" subtitle="You are working without an account. Your projects are saved in this browser only." />
        <p className="max-w-[60ch] text-[15px] leading-relaxed text-ink-2">With a free account you can send a survey to real people and open your projects in any browser.</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => navigate('/start?plan=free')}>
            Create a free account
          </Button>
          <Button onClick={() => navigate('/signin?next=/settings/billing')}>Sign in</Button>
          <Link to="/pricing" className={clsx(link, 'ml-2 text-[14.5px]')}>
            Compare plans
          </Link>
        </div>
      </Card>
    );
  }

  const isTeam = account.effective === 'team';
  const summary = account.status === 'trialing' && !account.trialExpired ? null : planSummary(account, planName(account.plan));
  // Limits apply to live survey links and to each project on its own. The example never counts.
  const own = studies.filter((x) => !x.sample && x.team?.role !== 'member');
  const live = own.filter((x) => takesRoom(x, sales.paid)).length;
  const most = ANSWER_LIMIT[account.effective] ?? ANSWER_LIMIT.free;
  const largest = own.filter((x) => x.live && (isTeam || !sales.paid.includes(x.id))).reduce((n, x) => Math.max(n, x.responses.length), 0);
  const bought = sales.paid.map((id) => ({ id, study: own.find((x) => x.id === id) }));
  const wanted = params.get('project');
  const forSale = own.filter((x) => isLocked(x, account.effective, sales)).sort((a, b) => Number(b.id === wanted) - Number(a.id === wanted) || b.responses.length - a.responses.length);
  const status =
    account.status === 'trialing' && !account.trialExpired
      ? { tone: 'active' as const, label: 'Trial' }
      : account.status === 'active'
        ? { tone: 'green' as const, label: 'Active' }
        : account.status === 'past_due'
          ? { tone: 'red' as const, label: 'Payment failed' }
          : null;

  const manage = async () => {
    setBusy(true);
    setErr(null);
    try {
      await openPortal();
    } catch (e) {
      setErr(problemText(e, 'Your billing page did not open. Try again in a minute.'));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[24px]">
              {planName(account.effective)} plan
              {status && <Badge tone={status.tone}>{status.label}</Badge>}
            </h2>
            <p className="mt-1 text-[14.5px] text-ink-2">{priceOf(account)}</p>
            {summary && <p className={clsx('mt-2 max-w-[60ch] text-[14.5px]', summary.tone === 'warn' ? 'text-dear-deep' : 'text-ink-2')}>{summary.text}</p>}
            {account.status === 'active' && account.currentPeriodEnd && !account.cancelAtPeriodEnd && <p className="mt-1 text-[14.5px] text-ink-2">Renews on {shortDate(account.currentPeriodEnd)}.</p>}
          </div>
          {account.hasBilling && (
            <Button variant={account.status === 'past_due' ? 'primary' : undefined} icon={<CreditCard size={14} />} loading={busy} onClick={manage}>
              {account.status === 'past_due' ? 'Update your card' : subscribed(account) ? 'Manage your plan' : 'Cards and invoices'}
            </Button>
          )}
        </div>
        {err && (
          <p role="alert" className="mt-4 rounded-[10px] bg-dear-wash px-3 py-2.5 text-[14px] text-dear-deep">
            {err}
          </p>
        )}
        <div className="mt-6 grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
          {(
            [
              ['Live surveys', live, ACTIVE_STUDY_LIMIT[account.effective] ?? 1],
              ['Answers in your largest survey', largest, most],
            ] as const
          ).map(([label, used, cap]) => (
            <div key={label}>
              <div className="flex justify-between gap-3 text-[14px]">
                <span className="text-muted">{label}</span>
                <span className="font-medium whitespace-nowrap tabular">
                  {num(used)} of {num(cap)}
                </span>
              </div>
              <Progress value={Math.min(1, used / cap)} className="mt-1.5 h-1.5" />
            </div>
          ))}
        </div>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
          Each survey can collect {num(most)} answers. Imported files and the example don’t count{bought.length > 0 && !isTeam ? ', and neither do projects you paid for' : ''}.
        </p>
        {on.notYet && <p className="mt-4 border-t border-line pt-4 text-[14.5px] leading-relaxed text-ink-2">{NOT_OPEN}</p>}
      </Card>

      {bought.length > 0 && (
        <Card className="p-6">
          <CardHeader title={bought.length === 1 ? 'The project you paid for' : 'Projects you paid for'} subtitle={`${bought.length === 1 ? 'It keeps' : 'They keep'} the full recommendation on every plan, and can collect up to ${num(PROJECT_ANSWERS)} answers${bought.length === 1 ? '' : ' each'}.`} />
          <ul className="border-b border-line">
            {bought.map(({ id, study }) => (
              <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line py-3 text-[15px]">
                {study ? (
                  <Link to={projectHref(id, 'recommendation')} className={link}>
                    {study.name}
                  </Link>
                ) : (
                  <span className="text-muted">A project you deleted</span>
                )}
                {study && <span className="text-[14px] text-muted tabular">{num(study.responses.length)} answers</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {forSale.length > 0 && (
        <Card className="p-6">
          <CardHeader title={`Pay for one project, $${PROJECT_PRICE} once`} subtitle={`You get its full recommendation and room for ${num(PROJECT_ANSWERS)} answers. It does not renew.`} />
          <ul className="border-b border-line">
            {forSale.slice(0, 5).map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line py-3">
                <span className="min-w-0 text-[15px]">
                  <span className="block font-semibold wrap-anywhere">{x.name}</span>
                  <span className="block text-[14px] text-muted">
                    {x.responses.length ? `${num(x.responses.length)} ${x.responses.length === 1 ? 'answer' : 'answers'}` : 'No answers yet'}
                    {x.responses.length < MIN_ANSWERS && `. The recommendation needs ${num(MIN_ANSWERS)}.`}
                  </span>
                </span>
                <PayButton study={x} variant={x.id === wanted || (!wanted && x.responses.length >= MIN_ANSWERS) ? 'primary' : 'secondary'} label={`Pay $${PROJECT_PRICE} for ${x.name}`}>
                  {`Pay $${PROJECT_PRICE}`}
                </PayButton>
              </li>
            ))}
          </ul>
          {forSale.length > 5 && <p className="mt-3 text-[14px] text-muted">You can pay for your other projects from their recommendation.</p>}
        </Card>
      )}

      {step !== 'manage' && (
        <Card className="p-6">
          <CardHeader title={isTeam ? 'Keep Team after the trial' : 'Team'} subtitle={`${teamPrice('monthly')}, or ${teamPrice('annual')}.`} />
          <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-2">
            <ul className="space-y-2 text-[15px] leading-snug text-ink-2">
              {plansNow(on)
                .find((p) => p.id === 'team')!
                .features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check size={16} className="mt-0.5 shrink-0 text-pine" strokeWidth={2.5} aria-hidden />
                    {f}
                  </li>
                ))}
            </ul>
            <TeamAction primary={forSale.length === 0} />
          </div>
          <p className="mt-6 border-t border-line pt-4 text-[14.5px] text-ink-2">
            <Link to="/pricing" className={link}>
              Compare all plans
            </Link>
            . Need more than Team includes?{' '}
            <a className={link} href="mailto:hello@avivbraun.com?subject=Goldilocks%20for%20a%20larger%20team">
              Write to us
            </a>
            .
          </p>
        </Card>
      )}
    </div>
  );
}
