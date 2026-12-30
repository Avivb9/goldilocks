/**
 * Projects that several people work in. Everyone keeps a full copy in their own browser, so typing never waits
 * for the server. Each change goes up part by part, and what the others changed comes back and is joined in.
 */
import { useCallback, useEffect, useState } from 'react';
import { projectHref } from '../logic/project';
import { changes, intoStudy, joinCopies, lighter, readable, same, sharedCopy, withParts, type Copy } from '../logic/team';
import { uid } from '../logic/format';
import type { Study } from '../logic/types';
import { useStore } from '../store/useStore';
import { NEEDS, useAbility } from './abilities';
import { accountName, api, beforeSignOut, rpc, TEAM_KEY, useCloud } from './cloud';
import { catchUp } from './surveys';

export interface Person {
  id: number;
  email: string;
  name: string | null;
  joined: boolean;
  you: boolean;
  /** The invite was not used in time. */
  expired: boolean;
  /** When the invite was last emailed. */
  sentAt: string | null;
  /** The secret part of the invite link. Only the owner gets it, until the person has joined. */
  token: string | null;
}
export interface Team {
  role: 'owner' | 'member';
  owner: string;
  people: Person[];
}
type Role = Team['role'];
interface Listed {
  id: string;
  studyId: string;
  version: number;
  role: Role;
  /** Who made the project. */
  owner: string | null;
}
/** The mark on a project in this browser. The owner's name is only of use to the others. */
const mark = (p: Pick<Listed, 'id' | 'role' | 'owner'>, version: number): NonNullable<Study['team']> => ({
  id: p.id,
  role: p.role,
  version,
  ...(p.role === 'member' && p.owner ? { owner: p.owner } : {}),
});

export const joinUrl = (token: string) => `${window.location.origin}/join/${token}`;

const said = (e: unknown) => (e instanceof Error ? e.message : '');

// ── The last copy this browser and the server agreed on, for each project. It shows what changed here since. ──
interface Agreed {
  version: number;
  copy: Copy;
}
let agreedCopies: Record<string, Agreed> | null = null;

function agreed(): Record<string, Agreed> {
  if (agreedCopies) return agreedCopies;
  try {
    agreedCopies = JSON.parse(localStorage.getItem(TEAM_KEY) ?? '{}') as Record<string, Agreed>;
  } catch {
    agreedCopies = {};
  }
  return agreedCopies;
}

function agreeOn(project: string, now: Agreed | null) {
  const all = agreed();
  if (now) all[project] = { version: now.version, copy: lighter(now.copy) };
  else delete all[project];
  try {
    localStorage.setItem(TEAM_KEY, JSON.stringify(all));
  } catch {
    // No room. It stays in memory, and after a reload the server's copy is used.
    try {
      localStorage.removeItem(TEAM_KEY);
    } catch {
      /* storage blocked */
    }
  }
}

/** Only usable when it belongs to the copy that is in the project. Another tab or browser may have moved on. */
const agreedFor = (study: Study): Agreed | null => {
  const a = study.team && agreed()[study.team.id];
  return a && a.version === study.team?.version ? a : null;
};

// ── One thing at a time, so two answers from the server never cross ──
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job);
  queue = next.catch(() => undefined);
  return next;
}

const find = (id: string) => useStore.getState().studies.find((s) => s.id === id);
function setStudy(id: string, patch: Partial<Study>) {
  useStore.setState((st) => ({ studies: st.studies.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
}

/** A project as it was when nothing was left to send. */
const settled = new Map<string, { study: Study; memos: unknown }>();
/** Said once per visit, not every few seconds. */
const told = new Set<string>();
function tellOnce(key: string, message: string, kind: 'info' | 'error' = 'info') {
  if (told.has(key)) return;
  told.add(key);
  useStore.getState().toast(message, kind);
}

const onScreen = (id: string) => window.location.pathname.startsWith(`/projects/${id}/`);
const lastNews = new Map<string, number>();

function partName(path: string): string {
  if (path === 'rec.currentPrice') return 'today’s price';
  if (path === 'name') return 'the project’s name';
  if (path === 'status') return 'whether the survey is open';
  if (path.startsWith('pack')) return 'the plans';
  if (path.startsWith('rec')) return 'the recommendation';
  if (path.startsWith('memos')) return 'a text';
  return 'the survey';
}

/** Joins the server's copy into the project. Without an agreed copy nobody knows what changed here, so the server's counts. */
function take(id: string, was: Copy | null, theirs: Copy, version: number, by: string | null) {
  const st = useStore.getState();
  const before = st.studies.find((s) => s.id === id);
  if (!before?.team) return;
  const mine = sharedCopy(before, st.memos);
  const { value, clashes, both } = joinCopies(was ?? mine, mine, theirs);
  const team = { ...before.team, version };
  if (same(value, mine)) setStudy(id, { team });
  else {
    const { study, memos } = intoStudy(value, before, id, new Date().toISOString());
    // What stayed the same stays the same object, so the screen only redraws what changed.
    const kept = Object.fromEntries(Object.entries(study).map(([k, v]) => [k, same(v, before[k as keyof Study]) ? before[k as keyof Study] : v])) as unknown as Study;
    const texts = st.memos.filter((m) => m.studyId === id);
    useStore.setState((now) => ({
      studies: now.studies.map((s) => (s.id === id ? { ...kept, team } : s)),
      ...(same(texts, memos) ? {} : { memos: [...memos, ...now.memos.filter((m) => m.studyId !== id)] }),
    }));
  }
  agreeOn(team.id, { version, copy: theirs });

  const account = useCloud.getState().account;
  const other = by && by !== (accountName(account) || account?.email) ? by : null;
  if (clashes.length) {
    // A new price in the plans also moves the price on the recommendation. That is one change, not two.
    const what = partName(clashes.find((c) => c.startsWith('pack')) ?? clashes[0]);
    st.toast(other ? `You and ${other} both changed ${what} in “${before.name}”. Your version was kept.` : `You changed ${what} in “${before.name}” in two places. The version here was kept.`, 'info');
  } else if (both.length) {
    st.toast(other ? `You and ${other} rewrote the same paragraph in “${before.name}”. Both versions are in the text now.` : 'You rewrote the same paragraph in two places. Both versions are in the text now.', 'info');
  } else if (other && was && onScreen(id) && !same(value, mine) && Date.now() - (lastNews.get(id) ?? 0) > 60_000) {
    lastNews.set(id, Date.now());
    st.toast(`Updated with changes by ${other}`, 'info');
  }
}

/** The project is not shared with this person any more. */
function gone(study: Study) {
  if (!study.team) return;
  agreeOn(study.team.id, null);
  settled.delete(study.id);
  if (study.team.role === 'owner') return setStudy(study.id, { team: undefined });
  const watching = onScreen(study.id);
  removeHere(study.id);
  const st = useStore.getState();
  st.notify({ title: `“${study.name}” is no longer shared with you`, body: 'The person who shared it stopped, or took you off the project.', href: '/projects', kind: 'study' });
  if (watching) st.toast(`“${study.name}” is no longer shared with you.`, 'info');
}

function removeHere(id: string) {
  useStore.setState((st) => ({ studies: st.studies.filter((s) => s.id !== id), memos: st.memos.filter((m) => m.studyId !== id) }));
}

const newerApp = (study: { id: string; name: string }) =>
  tellOnce(`new-${study.id}`, `“${study.name}” was changed with a newer version of Goldilocks. Reload this page to keep working on it.`, 'error');

/** Gets what others changed, and sends what changed here. `latest` is the newest version known to exist. */
async function exchange(id: string, latest: number): Promise<void> {
  for (let tries = 0; tries < 5; tries++) {
    const study = find(id);
    if (!study?.team) return;
    const project = study.team.id;
    let was = agreedFor(study);
    if (!was || latest > was.version) {
      const news = await rpc<{ version: number; by: string | null; parts: Copy } | null>('saas_gl_project_get', { p_project: project, p_version: was?.version ?? 0 });
      if (!news) return gone(study);
      const theirs = withParts(was?.copy ?? {}, news.parts);
      if (!readable(theirs)) return newerApp(study);
      take(id, was?.copy ?? null, theirs, news.version, news.by);
      was = { version: news.version, copy: theirs };
      latest = news.version;
    }
    const st = useStore.getState();
    const now = find(id);
    if (!now) return;
    const last = settled.get(id);
    if (last?.study === now && last.memos === st.memos) return;
    const parts = changes(was.copy, sharedCopy(now, st.memos));
    if (!Object.keys(parts).length) {
      settled.set(id, { study: now, memos: st.memos });
      return;
    }
    let r: { saved: boolean; version: number; parts: Copy; by: string | null } | null;
    try {
      r = await rpc('saas_gl_project_put', { p_project: project, p_version: was.version, p_parts: parts });
    } catch (e) {
      if (/project too large/.test(said(e))) return tellOnce(`big-${id}`, `“${now.name}” is too large to share now. Your last changes are only in this browser.`, 'error');
      throw e;
    }
    if (!r) return gone(now);
    const base = r.saved ? withParts(was.copy, parts) : was.copy;
    const theirs = withParts(base, r.parts);
    if (!readable(theirs)) return newerApp(now);
    take(id, base, theirs, r.version, Object.keys(r.parts).length ? r.by : null);
    latest = r.version;
    // Once more after saving: something may have been typed while it was on its way.
  }
}

/** Puts a project from the server into this browser. */
function addHere(p: Listed, copy: Copy) {
  const team = mark(p, p.version);
  const before = find(p.studyId);
  if (before && p.role === 'owner') {
    setStudy(p.studyId, { team });
    return take(p.studyId, null, copy, p.version, null);
  }
  if (before) setAside(before);
  const { study, memos } = intoStudy(copy, undefined, p.studyId, new Date().toISOString());
  useStore.setState((st) => ({ studies: [{ ...study, team }, ...st.studies], memos: [...memos, ...st.memos.filter((m) => m.studyId !== p.studyId)] }));
  agreeOn(p.id, { version: p.version, copy });
}

/** Keeps a project of this person that happens to have the same id as one they were invited to. */
function setAside(study: Study) {
  const id = uid('study');
  useStore.setState((st) => ({
    studies: st.studies.map((s) => (s.id === study.id ? { ...s, id, slug: `${s.slug}-${id.slice(-4)}`, live: false, responses: s.responses.map((r) => ({ ...r, id: r.id.replace(study.id, id) })) } : s)),
    memos: st.memos.map((m) => (m.studyId === study.id ? { ...m, studyId: id } : m)),
  }));
}

/** Surveys whose answers were read in full during this visit. */
const caught = new Set<string>();

let shares = false;
/** Compares every shared project with the server. */
async function look(): Promise<void> {
  const list = await rpc<Listed[]>('saas_gl_projects', {});
  shares = list.length > 0;
  for (const p of list) {
    const study = find(p.studyId);
    if (study && (study.team?.id === p.id || (p.role === 'owner' && !study.sample))) {
      // The mark is missing in a browser that last saw the project before it was shared.
      const was = study.team;
      const known = was?.id === p.id && was.role === p.role;
      const team = mark(p, known ? was.version : 0);
      if (!known || was.owner !== team.owner) setStudy(study.id, { team });
      await exchange(p.studyId, p.version);
    } else {
      const all = await rpc<{ version: number; parts: Copy } | null>('saas_gl_project_get', { p_project: p.id, p_version: 0 });
      if (!all) continue;
      const copy = withParts({}, all.parts);
      if (!readable(copy)) {
        newerApp({ id: p.id, name: typeof copy.name === 'string' ? copy.name : 'A shared project' });
        continue;
      }
      addHere({ ...p, version: all.version }, copy);
    }
    const now = find(p.studyId);
    if (!now?.live || caught.has(`${now.id} ${now.status}`)) continue;
    // Answers come from the survey link. The app only follows open surveys, so a closed one is read here once.
    await catchUp(now);
    caught.add(`${now.id} ${now.status}`);
  }
  for (const s of useStore.getState().studies) {
    if (!s.team || list.some((p) => p.id === s.team?.id)) continue;
    // Asked again, because this can take a project out of someone's list.
    if ((await rpc('saas_gl_project_get', { p_project: s.team.id, p_version: s.team.version })) === null) gone(s);
  }
}

/** Sends what changed here, without asking for news. */
async function send(): Promise<void> {
  for (const s of useStore.getState().studies) {
    const was = s.team && agreedFor(s);
    if (was) await exchange(s.id, was.version);
  }
}

beforeSignOut.push(() => inTurn(send));

const EVERY = 10_000;
const EVERY_WITHOUT = 60_000;

/** While the app is open, keeps shared projects the same for everyone in them. */
export function useTeams() {
  const signedIn = useCloud((s) => !!s.account);
  const on = useAbility(NEEDS.teams, signedIn) && signedIn;
  useEffect(() => {
    if (!on) return;
    let stop = false;
    let timer: number | undefined;
    let sending: number | undefined;
    const round = async () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'visible')
        try {
          await inTurn(look);
        } catch (e) {
          console.warn('shared projects not updated', e);
        }
      window.clearTimeout(timer);
      if (!stop) timer = window.setTimeout(round, shares ? EVERY : EVERY_WITHOUT);
    };
    void round();
    const back = () => document.visibilityState === 'visible' && void round();
    document.addEventListener('visibilitychange', back);
    const unsubscribe = useStore.subscribe((now, before) => {
      if ((now.studies === before.studies && now.memos === before.memos) || !now.studies.some((s) => s.team)) return;
      window.clearTimeout(sending);
      sending = window.setTimeout(() => void inTurn(send).catch((e) => console.warn('shared project not saved', e)), 1500);
    });
    return () => {
      stop = true;
      window.clearTimeout(timer);
      window.clearTimeout(sending);
      document.removeEventListener('visibilitychange', back);
      unsubscribe();
    };
  }, [on]);
}

// ── What people do in the dialog ──
function inviteProblem(e: unknown): Error {
  const why = said(e);
  if (/team plan needed/.test(why)) return new Error('Working together is part of the Team plan. Your account is on another plan now.');
  if (/invalid email/.test(why)) return new Error('That doesn’t look like an email address. Check it and try again.');
  if (/that is you/.test(why)) return new Error('That is your own email. Enter the address of the person you want to work with.');
  if (/project full/.test(why)) return new Error('A project can have 25 invited people, and this one does. Take someone off first.');
  if (/invalid project/.test(why)) return new Error('This project is too large to share. Copy it as a new project and import fewer answers.');
  if (/not signed in|no account/.test(why)) return new Error('Your sign-in ran out. Sign in again, then send the invite.');
  if (/not the owner/.test(why)) return new Error('Only the person who made this project can invite people.');
  return new Error('The invite was not made. Check your connection and try again.');
}

async function startTeam(id: string): Promise<string> {
  const st = useStore.getState();
  const study = find(id);
  if (!study) throw new Error('This project is not here any more.');
  if (study.team) return study.team.id;
  const { id: project } = await rpc<{ id: string }>('saas_gl_team_start', { p_study_id: id, p_data: sharedCopy(study, st.memos) });
  // It may have been shared from another browser before, so what counts is what the server has.
  const all = await rpc<{ version: number; parts: Copy } | null>('saas_gl_project_get', { p_project: project, p_version: 0 });
  if (!all) throw new Error('The project was not shared. Check your connection and try again.');
  const copy = withParts({}, all.parts);
  setStudy(id, { team: { id: project, role: 'owner', version: all.version } });
  if (all.version === 1) agreeOn(project, { version: 1, copy });
  else if (readable(copy)) take(id, null, copy, all.version, null);
  shares = true;
  return project;
}

export interface Invite {
  id: number;
  email: string;
  joined: boolean;
  token: string | null;
}

/** Invites an address. The first invite is what turns a project into a shared one. */
export const invite = (studyId: string, email: string): Promise<Invite> =>
  inTurn(async () => {
    try {
      // Checked before the first invite turns the project into a shared one.
      if (email.toLowerCase() === useCloud.getState().account?.email?.toLowerCase()) throw new Error('that is you');
      const project = await startTeam(studyId);
      return await rpc<Invite>('saas_gl_invite', { p_project: project, p_email: email });
    } catch (e) {
      throw inviteProblem(e);
    }
  });

let mailer: Promise<boolean> | null = null;
/** Whether this server can send email. Without it, people copy the link and send it themselves. */
export function canEmail(): Promise<boolean> {
  mailer ??= api<{ available: boolean }>('/api/invite').then(
    (r) => r.available === true,
    () => {
      mailer = null;
      return false;
    },
  );
  return mailer;
}
export const emailInvite = (member: number) => api<{ sent: boolean }>('/api/invite', { member });

/** Takes someone off the project, or takes an invite back. */
export async function removePerson(id: number): Promise<void> {
  await rpc('saas_gl_uninvite', { p_member: id });
}

const teamOf = (project: string) => rpc<Team | null>('saas_gl_team', { p_project: project });

/** Someone who was invited leaves. The project goes out of their list, and stays with everyone else. */
export const leaveTeam = (studyId: string): Promise<void> =>
  inTurn(async () => {
    const study = find(studyId);
    if (!study?.team) return;
    await send().catch(() => undefined);
    const me = (await teamOf(study.team.id))?.people.find((p) => p.you);
    if (me) await removePerson(me.id);
    agreeOn(study.team.id, null);
    removeHere(studyId);
  });

/** The owner stops sharing. The others lose the project, and the owner keeps it. */
export const endTeam = (studyId: string): Promise<void> =>
  inTurn(async () => {
    const team = find(studyId)?.team;
    if (!team) return;
    // What the others did last comes along first.
    await exchange(studyId, Infinity).catch(() => undefined);
    await rpc('saas_gl_team_end', { p_project: team.id });
    agreeOn(team.id, null);
    setStudy(studyId, { team: undefined });
  });

export interface Invited {
  project: string;
  from: string | null;
  /** Only for people who are in the project already. */
  studyId: string | null;
  state: 'open' | 'used' | 'expired';
}
export const invited = (token: string) => rpc<Invited | null>('saas_gl_invited', { p_token: token });

/** Uses an invite. Returns the project to open. */
export const joinTeam = (token: string): Promise<string> =>
  inTurn(async () => {
    let r: Listed & { data: Copy };
    try {
      r = await rpc('saas_gl_join', { p_token: token });
    } catch (e) {
      const why = said(e);
      if (/invite used/.test(why)) throw new Error('Someone has already used this invite. Ask for a new one.');
      if (/invite expired/.test(why)) throw new Error('This invite has run out. Ask for a new one.');
      if (/no invite/.test(why)) throw new Error('This invite was taken back. Ask the person who sent it.');
      if (/project exists/.test(why)) throw new Error('Your account already has a project with the same id, so this one can’t be opened with it. Sign in with another account.');
      if (/no account|not signed in/.test(why)) throw new Error('Your sign-in ran out. Sign in again, then open the invite.');
      throw new Error('The project did not open. Check your connection and try again.');
    }
    const copy = withParts({}, r.data);
    if (!readable(copy)) throw new Error('This project was changed with a newer version of Goldilocks. Reload this page and try again.');
    if (find(r.studyId)?.team?.id === r.id) await exchange(r.studyId, r.version);
    else addHere(r, copy);
    shares = true;
    const study = find(r.studyId);
    if (study?.live)
      await catchUp(study).then(
        () => caught.add(`${study.id} ${study.status}`),
        () => undefined,
      );
    return projectHref(r.studyId);
  });

/** The last answer for each project, so the header doesn't jump when a page opens. */
const lastTeam = new Map<string, Team | null>();

/** Who is in a project. Undefined until known. */
export function useTeam(project: string | undefined, watch = false) {
  const [team, setTeam] = useState<Team | null | undefined>(() => (project ? lastTeam.get(project) : undefined));
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(async () => {
    if (!project) return;
    try {
      const now = await teamOf(project);
      lastTeam.set(project, now);
      setTeam(now);
      setFailed(false);
    } catch (e) {
      console.warn('people not loaded', e);
      setFailed(true);
    }
  }, [project]);
  useEffect(() => {
    setTeam(project ? lastTeam.get(project) : undefined);
    if (!project) return;
    let stop = false;
    let timer: number | undefined;
    // Sooner while the list is open, or while someone still has to accept.
    const round = async () => {
      if (document.visibilityState === 'visible') await refresh();
      const waiting = lastTeam.get(project)?.people.some((p) => !p.joined && !p.expired);
      if (!stop) timer = window.setTimeout(round, watch ? 10_000 : waiting ? 20_000 : 60_000);
    };
    void round();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [project, refresh, watch]);
  return { team, failed, refresh };
}

/** For the tests in database/: one round without a screen. */
export const syncNow = () => inTurn(look);
