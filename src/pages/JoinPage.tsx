import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PublicMessage } from '../components/PublicShell';
import { Button } from '../components/ui';
import { signOut, useCloud } from '../lib/cloud';
import { problemText } from '../lib/problem';
import { rememberReturn } from '../lib/returnTo';
import { invited, joinTeam, type Invited } from '../lib/teams';
import { projectHref } from '../logic/project';
import { useStore } from '../store/useStore';

const main = 'press inline-flex h-11 items-center rounded-[10px] bg-pine px-5 text-[15px] font-semibold text-white hover:bg-pine-deep';
const quiet = 'font-semibold text-pine underline underline-offset-4';

/** Set when someone signs up or in from an invite: they said yes to opening the project already. */
const CHOSEN = 'goldilocks-joining';
function choose(token: string) {
  try {
    localStorage.setItem(CHOSEN, token);
  } catch {
    /* storage blocked: they press the button once more */
  }
}
function takeChosen(token: string): boolean {
  try {
    const was = localStorage.getItem(CHOSEN);
    localStorage.removeItem(CHOSEN);
    return was === token;
  } catch {
    return false;
  }
}

/** Where an invite link leads. It says who invited you to what before it asks for an account. */
export function JoinPage() {
  const { token = '' } = useParams();
  const here = `/join/${token}`;
  const { ready, session, account } = useCloud();
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [info, setInfo] = useState<Invited | null>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setInfo(await invited(token));
    } catch {
      setFailed(true);
    }
  }, [token]);
  // Who is signed in changes the answer: people who are in the project already get to open it.
  const who = account?.email;
  useEffect(() => {
    if (ready) void load();
  }, [ready, who, load]);
  useEffect(() => {
    document.title = 'Your invite | Goldilocks';
  }, []);

  const open = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const to = await joinTeam(token);
      toast(`You are in “${info?.project}”. Everyone in it sees what you change.`);
      navigate(to, { replace: true });
    } catch (e) {
      setProblem(problemText(e, 'The project did not open. Check your connection and try again.'));
      setBusy(false);
      void load();
    }
  };

  const start = useRef(open);
  start.current = open;
  const canOpen = !!account && info?.state === 'open' && !info.studyId;
  useEffect(() => {
    if (canOpen && takeChosen(token)) void start.current();
  }, [canOpen, token]);

  if (failed)
    return (
      <PublicMessage
        title="The invite did not load"
        body="Check your connection and try again. Trying does not use up the invite."
        action={
          <Button variant="primary" size="lg" onClick={() => void load()}>
            Try again
          </Button>
        }
      />
    );
  if (!ready || info === undefined)
    return (
      <PublicMessage
        title="Opening your invite"
        body={
          <span role="status" className="flex items-center gap-2">
            <Loader2 size={16} className="animate-spin" aria-hidden /> This takes a second.
          </span>
        }
      />
    );
  if (!info) return <PublicMessage title="This invite does not work" body="It was taken back, or part of the link is missing. Ask the person who sent it for a new one." action={<Link to="/" className={quiet}>See what Goldilocks does</Link>} />;

  const from = info.from ?? 'Someone';
  const signIn = `/signin?next=${encodeURIComponent(here)}`;
  if (info.studyId)
    return (
      <PublicMessage
        title={info.state === 'used' ? `You are in “${info.project}” already` : `This is an invite to your own project`}
        body={info.state === 'used' ? 'You can always find it under Projects.' : `Send this link to the person you want to work with on “${info.project}”. It works for one person.`}
        action={
          <Link to={projectHref(info.studyId)} className={main}>
            Open the project
          </Link>
        }
      />
    );
  if (info.state === 'expired') return <PublicMessage title="This invite has run out" body={`Invites work for 14 days. Ask ${from} for a new one to “${info.project}”.`} action={account ? <Link to="/projects" className={quiet}>Go to your projects</Link> : <Link to="/" className={quiet}>See what Goldilocks does</Link>} />;
  if (info.state === 'used')
    return (
      <PublicMessage
        title="This invite was used already"
        body={account ? `Someone joined “${info.project}” with it, from another account than ${account.email}. If that was not you, ask ${from} for your own invite.` : `If that was you, sign in to open “${info.project}”. If not, ask ${from} for your own invite.`}
        action={
          account ? (
            <button type="button" className={quiet} onClick={() => void signOut(signIn)}>
              Sign in with another account
            </button>
          ) : (
            <Link to={signIn} className={main}>
              Sign in
            </Link>
          )
        }
      />
    );

  return (
    <PublicMessage
      title={`${from} invited you to work on “${info.project}”`}
      body="Goldilocks finds the price buyers accept, from a short survey. You can change the survey, the plans and the recommendation together, and you both see every answer."
      action={
        account ? (
          <>
            <Button variant="primary" size="lg" loading={busy} onClick={() => void open()}>
              Open the project
            </Button>
            {problem && (
              <p role="alert" className="mt-4 rounded-[10px] bg-dear-wash p-3 text-[14.5px] text-dear-deep ring-1 ring-dear-line">
                {problem}
              </p>
            )}
            <p className="mt-4 text-[14.5px] text-muted wrap-anywhere">
              You are signed in as {account.email}.{' '}
              <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => void signOut(here)}>
                Use another account
              </button>
            </p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link to="/start?plan=free" onClick={() => {
                  choose(token);
                  rememberReturn(here);
                }} className={main}>
                {session ? 'Finish your account' : 'Create a free account'}
              </Link>
              {!session && (
                <Link to={signIn} onClick={() => choose(token)} className={quiet}>
                  I have an account
                </Link>
              )}
            </div>
            <p className="mt-4 text-[14.5px] text-muted">Free, with only an email and a password. No card.</p>
          </>
        )
      }
    />
  );
}
