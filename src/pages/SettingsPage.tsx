import clsx from 'clsx';
import { plansNow, TRIAL_DAYS, planById, seatPrice, type Billing } from '../data/pricing';
import { NEEDS, useAbility, useSwitchedOn } from '../lib/abilities';
import { openPortal, planSummary, startCheckout, useCloud } from '../lib/cloud';
import { problemText } from '../lib/problem';
import { Bell, CreditCard, SlidersHorizontal, User, Users } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Badge, Button, Card, CardHeader, ConfirmModal, FieldError, Input, Label, PageHeader, Progress, Select, Switch } from '../components/ui';
import { num, shortDate } from '../logic/format';
import type { BillingPeriod, Currency } from '../logic/types';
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
  return (
    <div>
      <PageHeader title="Settings" description="Your profile, plan and how Goldilocks behaves." />
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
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

const LIMITS: Record<string, { studies: number; answers: number }> = {
  free: { studies: 1, answers: 50 },
  starter: { studies: 2, answers: 500 },
  team: { studies: 10, answers: 5000 },
};

function BillingTab() {
  const on = useSwitchedOn();
  const navigate = useNavigate();
  const studies = useStore((s) => s.studies);
  const { session, account } = useCloud();
  const [billing, setBilling] = useState<Billing>('annual');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!session || !account) {
    return (
      <Card className="p-6">
        <CardHeader title="Plan and billing" subtitle="You are working without an account. Your projects are saved in this browser only." />
        <p className="max-w-[60ch] text-[14px] leading-relaxed text-ink-2">
          Start a {TRIAL_DAYS}-day trial to save your work to an account and send real surveys. No card needed for the trial.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => navigate('/start?plan=team')}>
            Start free trial
          </Button>
          <Button onClick={() => navigate('/signin?next=/settings/billing')}>Sign in</Button>
        </div>
      </Card>
    );
  }

  const plan = planById(account.plan);
  const effective = planById(account.effective) ?? planById('free')!;
  const limits = LIMITS[effective.id] ?? LIMITS.free;
  const summary = planSummary(account, (id) => planById(id)?.name ?? id);
  const subscribed = account.hasBilling && ['active', 'past_due', 'trialing'].includes(account.status);
  // Limits apply to live survey links and to each project on its own. Samples never count.
  const own = studies.filter((x) => !x.sample);
  const liveStudies = own.filter((x) => x.live && x.status === 'fielding').length;
  const largest = own.reduce((n, x) => Math.max(n, x.responses.length), 0);
  const status =
    account.status === 'trialing' && !account.trialExpired
      ? { tone: 'active' as const, label: 'Trial' }
      : account.status === 'active'
        ? { tone: 'green' as const, label: 'Active' }
        : account.status === 'past_due'
          ? { tone: 'red' as const, label: 'Payment failed' }
          : { tone: 'gray' as const, label: 'Free' };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(problemText(e, 'Billing is unavailable right now. Try again in a minute.'));
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-[24px]">{(account.trialExpired || account.status === 'canceled' ? effective : plan ?? effective).name} plan</span>
              <Badge tone={status.tone}>{status.label}</Badge>
            </div>
            <div className="mt-1 text-[13px] text-muted">
              {subscribed && plan?.price
                ? `$${seatPrice(plan, account.billing)} ${plan.unit}${account.billing === 'annual' ? ', billed yearly' : ''}`
                : account.status === 'trialing' && !account.trialExpired
                  ? `Trial ends ${shortDate(account.trialEndsAt ?? '')}. No card on file, so nothing is charged.`
                  : 'Free for as long as you like.'}
            </div>
            {summary && <p className={clsx('mt-3 max-w-[60ch] text-[13.5px]', summary.tone === 'warn' ? 'text-dear-deep' : 'text-ink-2')}>{summary.text}</p>}
            {account.status === 'active' && account.currentPeriodEnd && !account.cancelAtPeriodEnd && (
              <p className="mt-3 text-[13px] text-ink-2">Renews on {shortDate(account.currentPeriodEnd)}.</p>
            )}
          </div>
          {account.hasBilling && (
            <Button icon={<CreditCard size={14} />} disabled={busy !== null} onClick={() => run('portal', openPortal)}>
              {busy === 'portal' ? 'Opening…' : 'Manage billing'}
            </Button>
          )}
        </div>
        <div className="mt-6 grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
          {(
            [
              ['Live surveys', liveStudies, limits.studies],
              ['Answers in your largest project', largest, limits.answers],
            ] as const
          ).map(([label, used, cap]) => (
            <div key={label}>
              <div className="flex justify-between text-[12.5px]">
                <span className="text-muted">{label}</span>
                <span className="font-medium tabular">
                  {num(used)} / {num(cap)}
                </span>
              </div>
              <Progress value={Math.min(1, used / cap)} className="mt-1.5 h-1.5" />
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12px] text-faint">The answer limit applies to each project. The example never counts.</p>
        {account.hasBilling && (
          <p className="mt-4 border-t border-line pt-4 text-[13px] text-muted">Card, invoices, plan changes and cancellation are all in the billing portal, run by Stripe.</p>
        )}
      </Card>

      {!subscribed && (
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardHeader title="Choose a plan" subtitle={account.status === 'trialing' && !account.trialExpired ? 'Pick now and your trial still runs to the end. The first charge comes after.' : 'Secure checkout by Stripe. Cancel anytime.'} />
            <div className="inline-flex rounded-[10px] border border-line p-0.5 text-[13px]" role="group" aria-label="Billing period">
              {(['monthly', 'annual'] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => setBilling(b)}
                  aria-pressed={billing === b}
                  className={clsx('rounded-[6px] px-3 py-1.5 font-medium', billing === b ? 'bg-brand-900 text-white' : 'text-muted hover:text-ink')}
                >
                  {b === 'monthly' ? 'Monthly' : 'Yearly, 20% off'}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {plansNow(on).filter((p) => p.trial).map((p) => (
              <div key={p.id} className={clsx('flex flex-col rounded-[10px] border p-4', p.featured ? 'border-brand-500 ring-3 ring-brand-500/15' : 'border-line')}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[15px] font-semibold">{p.name}</span>
                  <span className="text-[20px] font-semibold tabular">
                    ${seatPrice(p, billing)}
                    <span className="text-[12px] font-normal text-muted"> {p.unit}</span>
                  </span>
                </div>
                <ul className="mt-3 flex-1 space-y-1 text-[12.5px] text-ink-2">
                  {p.features.map((f) => (
                    <li key={f}>· {f}</li>
                  ))}
                </ul>
                <Button variant={p.featured ? 'primary' : 'secondary'} className="mt-4 w-full" disabled={busy !== null} onClick={() => run(p.id, () => startCheckout(p.id, billing))}>
                  {busy === p.id ? 'Opening checkout…' : `Choose ${p.name}`}
                </Button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-muted">
            Pricing several products or regions?{' '}
            <a className="font-semibold text-brand-800 underline" href="mailto:hello@avivbraun.com?subject=Goldilocks%20Business">
              Contact us about Business
            </a>
            .
          </p>
        </Card>
      )}
      {err && (
        <p role="alert" className="rounded-[10px] bg-dear-wash px-3 py-2.5 text-[13.5px] text-dear-deep">
          {err}
        </p>
      )}
    </div>
  );
}
