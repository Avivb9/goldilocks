import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RecommendationDoc, type RecommendationView } from '../components/RecommendationDoc';
import { seedStudies } from '../data/seed';
import { recommendationFor } from './recommendOption';
import { linesOf, pageToShare, placeThreads, threadsOf, type Comment } from './sharedPage';

const study = seedStudies(Date.UTC(2026, 11, 1)).find((s) => s.id === 'pro-q3')!;
const viewOf = (over: Partial<RecommendationView> = {}): RecommendationView => ({ r: recommendationFor(study, true)!, currency: 'USD', today: 79, note: 'Please decide by Friday.', from: study.name, date: '2026-12-01T00:00:00.000Z', ...over });
const comment = (id: number, over: Partial<Comment> = {}): Comment => ({ id, line: 'why.0', quote: 'Most buyers accept $24.', name: 'Sam', body: 'Why?', byOwner: false, done: false, at: '', ...over });

describe('the page behind a shared link', () => {
  it('knows the same lines as the page people read', () => {
    const ids: string[] = [];
    renderToStaticMarkup(<RecommendationDoc view={viewOf()} extras={(id) => void ids.push(id)} />);
    expect(ids.length).toBeGreaterThan(8);
    expect(Object.keys(linesOf(viewOf().r)).sort()).toEqual([...ids].sort());
  });

  it('looks the same after the trip, and carries no answers', () => {
    const page = pageToShare(viewOf());
    const text = JSON.stringify(page);
    const back = JSON.parse(text) as typeof page;
    expect(renderToStaticMarkup(<RecommendationDoc view={back.view} />)).toBe(renderToStaticMarkup(<RecommendationDoc view={viewOf()} />));
    for (const word of ['"cheap":', 'submittedAt', '"vw"', 'segmentMix', study.responses[0].id]) expect(text).not.toContain(word);
    expect(text.length).toBeLessThan(60_000);
  });

  it('notices when the page changed, but not when only the day did', () => {
    const stamp = pageToShare(viewOf()).stamp;
    expect(pageToShare(viewOf({ date: '2027-01-01T00:00:00.000Z' })).stamp).toBe(stamp);
    expect(pageToShare(viewOf({ note: 'Please decide by Monday.' })).stamp).not.toBe(stamp);
  });

  it('speaks to any reader about where typed-in numbers came from', () => {
    for (const f of viewOf().r.facts) expect(f.source).not.toMatch(/\byou\b/i);
  });
});

describe('comments on lines', () => {
  it('keeps an exchange together and calls it done only when all of it is', () => {
    const [a, b] = threadsOf([comment(3, { done: true }), comment(1, { done: true }), comment(2, { line: 'risk.0', quote: 'Other' })]);
    expect(a.comments.map((c) => c.id)).toEqual([1, 3]);
    expect([a.done, b.done]).toEqual([true, false]);
  });

  it('follows a line that moved or whose number changed, and keeps the rest apart', () => {
    const t = threadsOf([comment(1)]);
    expect(placeThreads(t, { 'why.0': 'Something new.', 'why.1': 'Most buyers accept $24.' }).at['why.1']).toEqual(t);
    expect(placeThreads(t, { 'why.0': 'Most buyers accept $29.', 'why.1': 'Something new.' }).at['why.0']).toEqual(t);
    expect(placeThreads(t, { 'why.0': 'Something new.' })).toEqual({ at: {}, rest: t });
    expect(placeThreads(t, {})).toEqual({ at: {}, rest: t });
  });
});
