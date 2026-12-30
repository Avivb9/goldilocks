import clsx from 'clsx';
import { Check, Link2, Mail, UserPlus, Users, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { planById, TRIAL_DAYS } from '../data/pricing';
import { NEEDS, useAbility } from '../lib/abilities';
import { useCloud } from '../lib/cloud';
import { copyText } from '../lib/copy';
import { problemText } from '../lib/problem';
import { rememberReturn } from '../lib/returnTo';
import { canEmail, emailInvite, endTeam, invite, joinUrl, leaveTeam, removePerson, useTeam, type Person, type Team } from '../lib/teams';
import { relativeTime } from '../logic/format';
import { projectHref } from '../logic/project';
import type { Study } from '../logic/types';
import { useStore } from '../store/useStore';
import { Avatar, Button, FieldError, IconButton, Input, Label, Modal } from './ui';

/** Who is in the project. The button sits next to its name, and opens the list. */
export function TeamButton({ study }: { study: Study }) {
  const signedIn = useCloud((s) => !!s.account);
  const plan = useCloud((s) => s.account?.effective);
  const can = useAbility(NEEDS.teams, !study.sample);
  const [open, setOpen] = useState(false);
  const { team, failed, refresh } = useTeam(can && signedIn ? study.team?.id : undefined, open);
  const [params, setParams] = useSearchParams();
  // Back from starting a trial, which they did to invite someone.
  const back = params.get('people') !== null;
  useEffect(() => {
    if (!back || !can) return;
    setParams({}, { replace: true });
    setOpen(true);
  }, [back, can, setParams]);
  // Before there is an account or a survey, there is nothing to work on together yet.
  if (study.sample || !can || (!signedIn && study.status === 'draft')) return null;
  const joined = team ? team.people.filter((p) => p.joined).length + 1 : 1;
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="ghost" className="h-10 px-3" icon={joined > 1 || (study.team && !team) ? <Users size={16} /> : <UserPlus size={16} />} onClick={() => setOpen(true)}>
        <span className="max-sm:sr-only">{joined > 1 ? `${joined} people` : study.team && !team ? 'People' : 'Invite people'}</span>
      </Button>
      {study.team || plan === 'team' ? <People study={study} open={open} onClose={close} team={study.team ? team : null} failed={failed} refresh={refresh} /> : <Offer study={study} open={open} onClose={close} signedIn={signedIn} />}
    </>
  );
}

/** For people whose plan can't invite anyone: what it does, what it costs, and what is free. */
function Offer({ study, open, onClose, signedIn }: { study: Study; open: boolean; onClose: () => void; signedIn: boolean }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const plan = planById('team')!;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Work on this project together"
      description="Invite people to change the survey, the plans and the recommendation with you. Everyone sees the same answers. The people you invite need only a free account."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            data-autofocus
            onClick={() => {
              if (signedIn) return navigate('/settings/billing');
              rememberReturn(`${pathname}?people=1`);
              navigate('/start?plan=team');
            }}
          >
            {signedIn ? 'See the Team plan' : 'Start a free Team trial'}
          </Button>
        </>
      }
    >
      <p className="text-[15px] leading-relaxed">
        This is part of the Team plan, ${plan.price} a month.{!signedIn && ` It is free for ${TRIAL_DAYS} days, with no card.`}
      </p>
      <p className="mt-3 border-t border-line pt-3 text-[14.5px] leading-relaxed text-ink-2">
        Should they only read and comment?{' '}
        <Link to={projectHref(study.id, 'recommendation')} onClick={onClose} className="font-semibold text-pine underline underline-offset-4">
          Share the recommendation
        </Link>{' '}
        instead. That is free, and they need no account.
      </p>
    </Modal>
  );
}

/** A question in the place it is about, so no second dialog opens on top of this one. */
function Ask({ children, yes, busy, onYes, onNo }: { children: ReactNode; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector('button')?.focus(), []);
  return (
    <div ref={box} role="group" aria-label={yes} className="rounded-[10px] bg-dear-wash p-3 text-[14.5px] leading-relaxed text-dear-deep ring-1 ring-dear-line">
      <p>{children}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button onClick={onNo}>Cancel</Button>
        <Button variant="danger" loading={busy} onClick={onYes}>
          {yes}
        </Button>
      </div>
    </div>
  );
}

function People({ study, open, onClose, team, failed, refresh }: { study: Study; open: boolean; onClose: () => void; team: Team | null | undefined; failed: boolean; refresh: () => Promise<void> }) {
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const me = useCloud((s) => s.account?.email);
  const [email, setEmail] = useState('');
  const [bad, setBad] = useState<string>();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; problem?: boolean } | null>(null);
  const [asking, setAsking] = useState<number | 'leave' | null>(null);
  const [mail, setMail] = useState<boolean>();
  const field = useRef<HTMLInputElement>(null);
  // The first invite makes the project a shared one, and only then is there a list to refresh.
  const again = useRef(refresh);
  again.current = refresh;
  const member = study.team?.role === 'member';

  useEffect(() => {
    if (!open) return;
    setSaid(null);
    setBad(undefined);
    setAsking(null);
    if (!member) void canEmail().then(setMail);
  }, [open, member]);

  const run = async (key: string, job: () => Promise<void>, otherwise: string) => {
    setBusy(key);
    setSaid(null);
    try {
      await job();
    } catch (e) {
      setSaid({ text: problemText(e, otherwise), problem: true });
    } finally {
      setBusy(null);
    }
  };

  const send = async (id: number, to: string) => {
    await emailInvite(id);
    setSaid({ text: `We emailed the invite to ${to}.` });
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const to = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(to)) {
      setBad(to ? 'That doesn’t look like an email address.' : 'Enter the email address of the person to invite.');
      field.current?.focus();
      return;
    }
    setBad(undefined);
    void run(
      'add',
      async () => {
        const p = await invite(study.id, to);
        setEmail('');
        if (p.joined) setSaid({ text: `${p.email} is in this project already.` });
        else if (mail) await send(p.id, p.email);
        else setSaid({ text: `The invite is ready. Goldilocks can’t email it yet, so copy the link below and send it to ${p.email}.` });
        await again.current();
        field.current?.focus();
      },
      'The invite was not made. Check your connection and try again.',
    );
  };
  const drop = (p: Person) =>
    void run(
      `drop-${p.id}`,
      async () => {
        await removePerson(p.id);
        setAsking(null);
        await again.current();
        setSaid({ text: p.joined ? `${p.name ?? p.email} is off the project.` : `The invite for ${p.email} no longer works.` });
        field.current?.focus();
      },
      'Nothing changed. Check your connection and try again.',
    );
  const end = () =>
    void run(
      'leave',
      async () => {
        await (member ? leaveTeam(study.id) : endTeam(study.id));
        onClose();
        toast(member ? `You left “${study.name}”.` : 'Only you can open this project now.');
        if (member) navigate('/projects', { replace: true });
      },
      member ? 'You are still in the project. Check your connection and try again.' : 'The project is still shared. Check your connection and try again.',
    );

  const people = team?.people ?? [];
  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-xl"
      title={member ? 'People in this project' : 'Work on this project together'}
      description={
        member
          ? `Everyone here can change the survey, the plans and the recommendation. Only ${team?.owner ?? 'the owner'} can invite people or delete the project.`
          : 'People you invite can change the survey, the plans and the recommendation. Only you can invite people or delete the project. They need a free account.'
      }
      footer={
        <Button variant="ghost" data-autofocus={member || undefined} onClick={onClose}>
          Done
        </Button>
      }
    >
      {!member && (
        <form noValidate onSubmit={add}>
          <Label htmlFor="invite-email">Their email</Label>
          <div className="flex gap-2 max-sm:flex-col">
            <Input ref={field} id="invite-email" type="email" data-autofocus autoComplete="off" placeholder="sam@company.com" className="h-11 min-w-0 flex-1 text-[15px]" value={email} invalid={!!bad} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" variant="primary" size="lg" loading={busy === 'add'}>
              {mail === false ? 'Create an invite' : 'Send the invite'}
            </Button>
          </div>
          <FieldError>{bad}</FieldError>
        </form>
      )}
      <p role={said?.problem ? 'alert' : 'status'} className={clsx(said && 'mt-3 rounded-[10px] p-3 text-[14.5px] leading-relaxed', said && (said.problem ? 'bg-dear-wash text-dear-deep ring-1 ring-dear-line' : 'bg-sunken text-ink-2'))}>
        {said?.text}
      </p>
      {study.team && team === undefined && <p className="mt-5 text-[14.5px] text-muted">{failed ? 'The list did not load. Check your connection.' : 'Loading the list…'}</p>}
      {team && (
        <ul className={clsx('border-t border-line', !member && 'mt-5')} aria-label="People in this project">
          <Row name={team.owner} you={team.role === 'owner'} note="Made this project" />
          {people.map((p) => (
            <Row key={p.id} name={p.name ?? p.email} you={p.you} note={p.joined ? (p.name && p.name !== p.email ? p.email : 'In the project') : p.expired ? 'The invite ran out. Invite this address again.' : `Has not joined yet${p.sentAt ? `. Emailed ${relativeTime(p.sentAt)}` : ''}`} waiting={!p.joined}>
              {!member && (
                <>
                  {!p.joined && !p.expired && p.token && <CopyInvite url={joinUrl(p.token)} email={p.email} />}
                  {!p.joined && !p.expired && mail && (
                    <Button size="sm" icon={<Mail size={14} />} loading={busy === `mail-${p.id}`} onClick={() => void run(`mail-${p.id}`, () => send(p.id, p.email).then(() => again.current()), 'The email was not sent. Copy the link and send it yourself.')}>
                      {p.sentAt ? 'Email again' : 'Email it'}
                    </Button>
                  )}
                  <IconButton label={p.joined ? `Take ${p.name ?? p.email} off the project` : `Take back the invite for ${p.email}`} className="h-9 w-9" onClick={() => (p.joined ? setAsking(p.id) : drop(p))}>
                    <X size={16} />
                  </IconButton>
                </>
              )}
              {asking === p.id && (
                <Ask yes="Take them off" busy={busy === `drop-${p.id}`} onYes={() => drop(p)} onNo={() => setAsking(null)}>
                  {p.name ?? p.email} loses this project straight away. What they changed stays.
                </Ask>
              )}
            </Row>
          ))}
        </ul>
      )}
      {study.team && (member || people.some((p) => p.joined)) && (
        <div className="mt-4">
          {asking === 'leave' ? (
            <Ask yes={member ? 'Leave the project' : 'Stop working together'} busy={busy === 'leave'} onYes={end} onNo={() => setAsking(null)}>
              {member ? 'The project goes out of your list. The others keep it, with everything you changed. To come back you need a new invite.' : 'Everyone else loses this project straight away. You keep it, with everything they changed.'}
            </Ask>
          ) : (
            <button type="button" onClick={() => setAsking('leave')} className="min-h-8 text-[14.5px] text-muted underline-offset-4 hover:text-ink hover:underline">
              {member ? 'Leave this project' : 'Stop working together'}
            </button>
          )}
        </div>
      )}
      {me && !member && !team && !study.team && <p className="mt-4 text-[13.5px] text-muted">Only you can open this project now, as {me}.</p>}
    </Modal>
  );
}

function Row({ name, you, note, waiting, children }: { name: string; you?: boolean; note: string; waiting?: boolean; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-3">
      <Avatar name={name} size={32} className={clsx(waiting && 'opacity-50')} />
      <span className="min-w-[180px] flex-1">
        <span className="block text-[15px] font-semibold wrap-anywhere">
          {name}
          {you && ' (you)'}
        </span>
        <span className="block text-[13.5px] text-muted wrap-anywhere">{note}</span>
      </span>
      {children}
    </li>
  );
}

function CopyInvite({ url, email }: { url: string; email: string }) {
  const toast = useStore((s) => s.toast);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(false), 1800);
    return () => window.clearTimeout(t);
  }, [done]);
  return (
    <Button
      size="sm"
      aria-label={`Copy the invite link for ${email}`}
      icon={done ? <Check size={14} /> : <Link2 size={14} />}
      onClick={async () => {
        if (await copyText(url)) setDone(true);
        else toast('Your browser blocked the copy. Try again, or use another browser.', 'error');
      }}
    >
      {done ? 'Copied' : 'Copy the link'}
    </Button>
  );
}
