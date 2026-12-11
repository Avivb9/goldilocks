import clsx from 'clsx';
import { PLANS, TRIAL_DAYS, planById, seatPrice, type Billing } from '../data/pricing';
import { openPortal, planSummary, startCheckout, useCloud } from '../lib/cloud';
import { Bell, CreditCard, Mail, MoreHorizontal, SlidersHorizontal, Trash2, User, Users } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Badge, Button, Card, CardHeader, ConfirmModal, FieldError, Input, Label, Menu, Modal, PageHeader, Progress, Select, Switch } from '../components/ui';
import { num, relativeTime, shortDate } from '../logic/format';
import type { BillingPeriod, Currency } from '../logic/types';
import { useStore, type Settings } from '../store/useStore';

const TABS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'workspace', label: 'Workspace', icon: Users },
  { id: 'defaults', label: 'Defaults', icon: SlidersHorizontal },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'billing', label: 'Billing', icon: CreditCard },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function SettingsPage() {
  const { tab = 'profile' } = useParams();
  const navigate = useNavigate();
  const valid = TABS.some((t) => t.id === tab);
  return (
    <div>
      <PageHeader title="Settings" description="Your profile, the Tidepool workspace and how Goldilocks behaves." />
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
    email: !EMAIL.test(form.email) ? 'Enter a valid email address.' : undefined,
    title: !form.title.trim() ? 'Add a role so teammates know who owns what.' : undefined,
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
      <CardHeader title="Profile" subtitle="How you appear on studies, scenarios and memos." />
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={form.name || 'A'} size={56} />
        <Button size="sm" onClick={() => toast('Avatars use your initials for now', 'info')}>
          Change photo
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="pname">Full name</Label>
          <Input id="pname" value={form.name} invalid={touched && !!errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <FieldError>{touched ? errors.name : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="ptitle">Role</Label>
          <Input id="ptitle" value={form.title} invalid={touched && !!errors.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <FieldError>{touched ? errors.title : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="pemail">Work email</Label>
          <Input id="pemail" type="email" value={form.email} invalid={touched && !!errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <FieldError>{touched ? errors.email : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="ptz">Time zone</Label>
          <Select id="ptz" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
            {['Asia/Jerusalem', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Asia/Singapore'].map((z) => (
              <option key={z}>{z}</option>
            ))}
          </Select>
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
  const members = useStore((s) => s.members);
  const invite = useStore((s) => s.inviteMember);
  const updateMember = useStore((s) => s.updateMember);
  const removeMember = useStore((s) => s.removeMember);
  const resetSampleData = useStore((s) => s.resetSampleData);
  const toast = useStore((s) => s.toast);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [wsName, setWsName] = useState('Tidepool');
  const [form, setForm] = useState({ name: '', email: '', role: 'Editor' as 'Admin' | 'Editor' | 'Viewer' });
  const [touched, setTouched] = useState(false);
  const errs = {
    name: form.name.trim().length < 2 ? 'Enter their name.' : undefined,
    email: !EMAIL.test(form.email)
      ? 'Enter a valid email address.'
      : members.some((m) => m.email.toLowerCase() === form.email.toLowerCase())
        ? 'This person is already in the workspace.'
        : undefined,
  };
  const send = () => {
    setTouched(true);
    if (errs.name || errs.email) return;
    invite({ name: form.name.trim(), email: form.email.trim(), role: form.role });
    toast(`Invitation sent to ${form.email.trim()}`);
    setInviteOpen(false);
    setForm({ name: '', email: '', role: 'Editor' });
    setTouched(false);
  };
  const removingMember = members.find((m) => m.id === removing);
  return (
    <div className="space-y-5">
      <Card className="p-6">
        <CardHeader title="Workspace" subtitle="Shared by everyone at Tidepool who works on pricing." />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="wsn">Workspace name</Label>
            <Input id="wsn" value={wsName} invalid={!wsName.trim()} onChange={(e) => setWsName(e.target.value)} />
            <FieldError>{!wsName.trim() ? 'Name is required.' : undefined}</FieldError>
          </div>
          <div>
            <Label htmlFor="wsd">Allowed email domain</Label>
            <Input id="wsd" value="tidepool.io" readOnly className="bg-sunken text-muted" />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button variant="primary" disabled={!wsName.trim()} onClick={() => toast('Workspace settings saved')}>
            Save
          </Button>
        </div>
      </Card>
      <Card pad={false}>
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <div className="text-[15px] font-semibold">Members</div>
            <div className="text-[12.5px] text-muted">{members.length} people · 8 seats on the Team plan</div>
          </div>
          <Button variant="primary" icon={<Mail size={14} />} onClick={() => setInviteOpen(true)} disabled={members.length >= 8}>
            Invite member
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={m.name} size={30} />
                      <div>
                        <div className="font-medium text-ink">
                          {m.name} {m.id === 'm1' && <span className="text-faint">(you)</span>}
                        </div>
                        <div className="text-[12px] text-muted">{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-muted">{m.title}</td>
                  <td className="px-3 py-3">{m.status === 'Invited' ? <Badge tone="amber">Invited</Badge> : <span className="text-[12px] text-faint">Active {relativeTime(m.lastActive)}</span>}</td>
                  <td className="px-3 py-3">
                    <Select
                      className="h-8 w-28"
                      value={m.role}
                      disabled={m.id === 'm1'}
                      onChange={(e) => {
                        updateMember(m.id, { role: e.target.value as typeof m.role });
                        toast(`${m.name} is now ${e.target.value === 'Admin' ? 'an' : 'a'} ${e.target.value}`);
                      }}
                    >
                      <option>Admin</option>
                      <option>Editor</option>
                      <option>Viewer</option>
                    </Select>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {m.id !== 'm1' && (
                      <Menu
                        trigger={({ toggle }) => (
                          <button onClick={toggle} aria-label={`Actions for ${m.name}`} className="inline-flex h-7 w-7 items-center justify-center rounded-[10px] text-muted hover:bg-sunken">
                            <MoreHorizontal size={16} />
                          </button>
                        )}
                        items={[
                          ...(m.status === 'Invited' ? [{ label: 'Resend invitation', icon: <Mail size={14} />, onSelect: () => toast(`Invitation resent to ${m.email}`) }] : []),
                          { label: 'Remove from workspace', icon: <Trash2 size={14} />, danger: true, onSelect: () => setRemoving(m.id) },
                        ]}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="p-6">
        <CardHeader title="Sample data" subtitle="Restore the original studies, scenarios and memo. Your profile settings are kept." />
        <Button onClick={() => setResetOpen(true)}>Restore sample workspace</Button>
      </Card>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite a teammate"
        description="They'll get an email with a link to join Tidepool on Goldilocks."
        footer={
          <>
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={send}>
              Send invitation
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="iname">Name</Label>
            <Input id="iname" value={form.name} invalid={touched && !!errs.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <FieldError>{touched ? errs.name : undefined}</FieldError>
          </div>
          <div>
            <Label htmlFor="iemail">Email</Label>
            <Input id="iemail" type="email" placeholder="name@tidepool.io" value={form.email} invalid={touched && !!errs.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <FieldError>{touched ? errs.email : undefined}</FieldError>
          </div>
          <div>
            <Label htmlFor="irole">Role</Label>
            <Select id="irole" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })}>
              <option>Admin</option>
              <option>Editor</option>
              <option>Viewer</option>
            </Select>
          </div>
        </div>
      </Modal>
      <ConfirmModal
        open={!!removingMember}
        onClose={() => setRemoving(null)}
        title={`Remove ${removingMember?.name ?? ''}?`}
        description="They lose access immediately. Studies and memos they own stay in the workspace."
        confirmLabel="Remove"
        onConfirm={() => {
          if (!removingMember) return;
          removeMember(removingMember.id);
          toast(`${removingMember.name} removed`);
        }}
      />
      <ConfirmModal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Restore the sample workspace?"
        description="Studies, scenarios, memos, members and notifications go back to their original state. This replaces anything you've added."
        confirmLabel="Restore"
        onConfirm={() => {
          resetSampleData();
          toast('Sample workspace restored');
        }}
      />
    </div>
  );
}

function DefaultsTab() {
  const defaults = useStore((s) => s.settings.defaults);
  const update = useStore((s) => s.updateSettings);
  const toast = useStore((s) => s.toast);
  const [form, setForm] = useState(defaults);
  const bad = form.targetResponses < 50 || form.targetResponses > 500;
  return (
    <Card className="p-6">
      <CardHeader title="Defaults" subtitle="Applied to new studies and analyses." />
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
          <Label htmlFor="dtarget" hint="50–500">
            Target responses
          </Label>
          <Input id="dtarget" type="number" value={form.targetResponses} invalid={bad} onChange={(e) => setForm({ ...form, targetResponses: Number(e.target.value) })} />
          <FieldError>{bad ? 'Choose between 50 and 500.' : undefined}</FieldError>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2.5 pb-2 text-[13px] text-ink-2">
            <Switch checked={form.trimOutliers} onChange={(v) => setForm({ ...form, trimOutliers: v })} label="Trim outliers by default" />
            Trim outliers by default in analysis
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
  const n = useStore((s) => s.settings.notifications);
  const update = useStore((s) => s.updateSettings);
  const toast = useStore((s) => s.toast);
  const rows: [keyof Settings['notifications'], string, string][] = [
    ['milestones', 'Fielding milestones', 'When a study reaches 50% of its target'],
    ['completed', 'Study completed', 'When a study reaches its target and analysis is ready'],
    ['memoViews', 'Memo activity', 'When someone opens a memo you shared'],
    ['digest', 'Weekly digest', 'Monday summary of studies, scenarios and memos'],
  ];
  const channels: [keyof Settings['notifications'], string][] = [
    ['inApp', 'In-app'],
    ['email', 'Email'],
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
              <Switch checked={n[k]} onChange={(v) => set(k, v)} label={title} />
            </div>
          ))}
        </div>
      </Card>
      <Card className="p-6">
        <CardHeader title="Channels" />
        <div className="flex flex-wrap gap-6">
          {channels.map(([k, label]) => (
            <label key={k} className="flex items-center gap-2.5 text-[13.5px]">
              <Switch checked={n[k]} onChange={(v) => set(k, v)} label={label} /> {label}
            </label>
          ))}
        </div>
      </Card>
    </div>
  );
}

const LIMITS: Record<string, { studies: number; responses: number; seats: number }> = {
  free: { studies: 1, responses: 50, seats: 1 },
  starter: { studies: 2, responses: 500, seats: 3 },
  team: { studies: 10, responses: 5000, seats: 15 },
};

function BillingTab() {
  const navigate = useNavigate();
  const studies = useStore((s) => s.studies);
  const { session, account } = useCloud();
  const [billing, setBilling] = useState<Billing>('annual');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!session || !account) {
    return (
      <Card className="p-6">
        <CardHeader title="Plan and billing" subtitle="You’re exploring the sample workspace without an account." />
        <p className="max-w-[60ch] text-[14px] leading-relaxed text-ink-2">
          Start a {TRIAL_DAYS}-day trial to save your work to an account, field real surveys and draft memos. No card needed for the trial.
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
  const responses = studies.reduce((n, x) => n + x.responses.length, 0);
  const status =
    account.status === 'trialing' && !account.trialExpired
      ? { tone: 'amber' as const, label: 'Trial' }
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
      setErr(e instanceof Error ? e.message : 'Billing is unavailable right now. Try again in a minute.');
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
            {summary && <p className={clsx('mt-3 max-w-[60ch] text-[13.5px]', summary.tone === 'warn' ? 'text-[#8a3a0a]' : 'text-ink-2')}>{summary.text}</p>}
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
              ['Survey responses', responses, limits.responses],
              ['Active studies', studies.filter((x) => x.status !== 'completed').length, limits.studies],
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
        <p className="mt-3 text-[12px] text-faint">The sample study counts here until you delete it from Workspace settings.</p>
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
                  {b === 'monthly' ? 'Monthly' : 'Yearly, 2 months free'}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {PLANS.filter((p) => p.trial).map((p) => (
              <div key={p.id} className={clsx('flex flex-col rounded-[18px] border p-4', p.featured ? 'border-brand-500 ring-3 ring-brand-500/15' : 'border-line')}>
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
              Ask about Business
            </a>
            .
          </p>
        </Card>
      )}
      {err && (
        <p role="alert" className="rounded-[10px] bg-[#fbeceb] px-3 py-2.5 text-[13.5px] text-[#8f2318]">
          {err}
        </p>
      )}
    </div>
  );
}
