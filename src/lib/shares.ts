/**
 * A recommendation behind a link: anyone who has it can read the page and comment on a line, without an account.
 * The link shows a copy of the page, made when it was shared or updated.
 */
import { useCallback, useEffect, useState } from 'react';
import type { RecommendationView } from '../components/RecommendationDoc';
import { projectHref } from '../logic/project';
import type { Comment, SharedPage } from '../logic/sharedPage';
import { useStore } from '../store/useStore';
import { databaseStep, NEEDS, useAbility } from './abilities';
import { rpc, useCloud } from './cloud';

export const sharedHref = (slug: string) => `/r/${slug}`;
export const sharedUrl = (slug: string) => `${window.location.origin}${sharedHref(slug)}`;

/** What the person who shared a page knows about it. */
export interface Shared {
  /** Null once the link is closed. */
  slug: string | null;
  updatedAt: string;
  stamp: string | null;
  comments: Comment[];
}

const said = (e: unknown) => (e instanceof Error ? e.message : '');

export async function sharePage(studyId: string, page: SharedPage): Promise<void> {
  try {
    await rpc('saas_gl_share', { p_study_id: studyId, p_page: page });
  } catch (e) {
    if (/page too large/.test(said(e))) throw new Error('This page is too long to share. Shorten the note at the top and try again.');
    if (/too many pages/.test(said(e))) throw new Error('You have shared 200 pages, which is the most one account can have. Stop sharing one first.');
    if (/no account|not signed in/.test(said(e))) throw new Error('Your sign-in ran out. Sign in again, then share the page.');
    throw new Error('The page was not shared. Check your connection and try again.');
  }
}

/** Closes the link. `forget` also deletes the page and its comments, for a project that is being deleted. */
export async function unsharePage(studyId: string, forget = false): Promise<void> {
  if (!useCloud.getState().account || (await databaseStep()) < NEEDS.sharing) return;
  await rpc('saas_gl_unshare', { p_study_id: studyId, p_forget: forget });
}

export async function setCommentDone(id: number, done: boolean): Promise<void> {
  await rpc('saas_gl_comment_done', { p_id: id, p_done: done });
}

/** The page behind a link, or null when the link is wrong or closed. */
export interface OpenPage {
  view: RecommendationView;
  updatedAt: string;
  /** Only for people who work on the project. */
  studyId: string | null;
  comments: Comment[];
}

const isLine = (l: unknown) => Array.isArray(l) && l.every((x) => typeof x === 'string' || (typeof x === 'object' && x !== null && 'display' in x));
const areLines = (l: unknown) => Array.isArray(l) && l.every(isLine);

/** Pages stay behind their links for years, so one saved by an older version may not fit the page any more. */
function canShow(view: RecommendationView | undefined): view is RecommendationView {
  const r = view?.r;
  return !!r && typeof r.title === 'string' && Array.isArray(r.range) && isLine(r.summary) && areLines(r.why) && areLines(r.risks) && areLines(r.limits) && !!r.test && isLine(r.test.intro) && areLines(r.test.steps) && Array.isArray(r.facts) && Array.isArray(r.segments);
}

export async function openPage(slug: string): Promise<OpenPage | 'unreadable' | null> {
  const page = await rpc<OpenPage | null>('saas_gl_shared', { p_slug: slug });
  if (!page) return null;
  return canShow(page.view) ? page : 'unreadable';
}

// ── Comments by people without an account. This browser remembers who they are and which comments are theirs. ──
const READER = 'goldilocks-reader';
interface Reader {
  name: string;
  /** Proves a comment is theirs, so they can take it back. */
  key: string;
  wrote: number[];
}

export function reader(): Reader {
  try {
    const r = JSON.parse(localStorage.getItem(READER) ?? 'null') as Partial<Reader> | null;
    if (r?.key) return { name: r.name ?? '', key: r.key, wrote: r.wrote ?? [] };
  } catch {
    /* storage blocked: they can still comment, but not take it back later */
  }
  return { name: '', key: crypto.randomUUID(), wrote: [] };
}

function remember(r: Reader) {
  try {
    localStorage.setItem(READER, JSON.stringify(r));
  } catch {
    /* storage blocked */
  }
}

export const COMMENT_MAX = 2000;

/** Adds a comment to a line, or an answer to an earlier comment. */
export async function sendComment(slug: string, to: { line: string } | { answer: number }, name: string, body: string): Promise<Comment> {
  const me = reader();
  try {
    const c = await rpc<Comment>('saas_gl_comment', { p_slug: slug, p_line: 'line' in to ? to.line : '', p_name: name, p_body: body, p_key: me.key, p_to: 'answer' in to ? to.answer : null });
    remember({ name: name.trim(), key: me.key, wrote: [...me.wrote, c.id].slice(-200) });
    return c;
  } catch (e) {
    const why = said(e);
    if (/closed/.test(why)) throw new Error('This page is no longer shared, so comments are closed. Copy your text if you need it.');
    if (/no such line/.test(why)) throw new Error('This part of the page has changed. Copy your comment, reload the page and add it again.');
    if (/too many comments/.test(why)) throw new Error('This page has 500 comments, which is the most it can hold.');
    if (/slow down/.test(why)) throw new Error('A lot of comments came in at once. Wait a few minutes and try again.');
    if (/invalid comment/.test(why)) throw new Error(`Add your name and a comment of up to ${COMMENT_MAX} characters.`);
    throw new Error('Your comment was not sent. Check your connection and try again.');
  }
}

export async function deleteComment(id: number): Promise<void> {
  const me = reader();
  await rpc('saas_gl_comment_delete', { p_id: id, p_key: me.key });
  remember({ ...me, wrote: me.wrote.filter((x) => x !== id) });
}

/** The last answer for each project, so coming back to a page doesn't start from "not known" again. */
const lastSeen = new Map<string, Shared | null>();

/** What is shared for a project, kept fresh while the page is open. Undefined until known, null when it never was shared. */
export function useShared(studyId: string, sample: boolean | undefined) {
  const signedIn = useCloud((s) => !!s.account);
  const can = useAbility(NEEDS.sharing, !sample);
  const [shared, setShared] = useState<Shared | null | undefined>(() => lastSeen.get(studyId));
  const look = useCallback(async () => {
    try {
      const now = await rpc<Shared | null>('saas_gl_share_state', { p_study_id: studyId });
      lastSeen.set(studyId, now);
      setShared(now);
    } catch (e) {
      console.warn('shared page not loaded', e);
      // Sharing again updates the same link, so offering it is safe even when we could not look.
      setShared((s) => (s === undefined ? null : s));
    }
  }, [studyId]);
  const on = can && signedIn;
  useEffect(() => {
    if (!on) return;
    void look();
    const again = () => document.visibilityState === 'visible' && void look();
    const timer = window.setInterval(again, 30_000);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [on, look]);
  return { can, signedIn, shared: on ? shared : undefined, look };
}

/** While the app is open, tells people about new comments on the pages they shared. */
export function useNewComments() {
  const signedIn = useCloud((s) => !!s.account);
  const can = useAbility(NEEDS.sharing, signedIn);
  const on = signedIn && can;
  useEffect(() => {
    if (!on) return;
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const after = useStore.getState().commentsSeen ?? 0;
        const found = await rpc<{ id: number; studyId: string; name: string }[]>('saas_gl_new_comments', { p_after: after });
        if (!found.length) return;
        const st = useStore.getState();
        st.setCommentsSeen(Math.max(...found.map((c) => c.id)));
        if (st.settings.notifications.comments === false) return;
        for (const s of st.studies) {
          const here = found.filter((c) => c.studyId === s.id);
          if (!here.length) continue;
          const names = [...new Set(here.map((c) => c.name))];
          st.notify({
            title: here.length === 1 ? `${names[0]} commented on your recommendation` : `${here.length} new comments on your recommendation`,
            body: here.length === 1 || names.length === 1 ? s.name : `${s.name}, from ${names.slice(0, 2).join(' and ')}${names.length > 2 ? ' and others' : ''}`,
            href: `${projectHref(s.id, 'recommendation')}#comments`,
            kind: 'study',
          });
        }
      } catch (e) {
        console.warn('new comments not loaded', e);
      }
    };
    void look();
    const timer = window.setInterval(() => void look(), 60_000);
    return () => window.clearInterval(timer);
  }, [on]);
}
