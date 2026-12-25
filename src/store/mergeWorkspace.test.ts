import { describe, expect, it } from 'vitest';
import { safePath } from '../lib/returnTo';
import { mergeWorkspace } from './mergeWorkspace';

const starters = { scenarios: ['base'], memos: ['sample-memo'] };
const save = (state: object) => JSON.stringify({ state, version: 5 });
const read = (text: string) => JSON.parse(text).state;

describe('mergeWorkspace', () => {
  const account = save({ studies: [{ id: 'a' }], scenarios: [{ id: 'base', isBaseline: true }], memos: [{ id: 'sample-memo' }], settings: { theme: 'x' } });

  it('adds what was made before signing in and keeps the account as it was', () => {
    const local = save({
      studies: [{ id: 'mine' }, { id: 'pro-q3', sample: true }],
      scenarios: [{ id: 'base', isBaseline: true }, { id: 'new', isBaseline: true }],
      memos: [{ id: 'sample-memo' }, { id: 'm1' }],
      settings: { theme: 'y' },
    });
    const s = read(mergeWorkspace(account, local, starters));
    expect(s.studies.map((x: { id: string }) => x.id)).toEqual(['mine', 'a']);
    expect(s.scenarios).toEqual([{ id: 'base', isBaseline: true }, { id: 'new', isBaseline: false }]);
    expect(s.memos.map((x: { id: string }) => x.id)).toEqual(['m1', 'sample-memo']);
    expect(s.settings).toEqual({ theme: 'x' });
  });

  it('never replaces a study the account already has', () => {
    const s = read(mergeWorkspace(account, save({ studies: [{ id: 'a', name: 'older copy' }] }), starters));
    expect(s.studies).toEqual([{ id: 'a' }]);
  });

  it('returns the account untouched when the browser copy is missing or broken', () => {
    expect(mergeWorkspace(account, null, starters)).toBe(account);
    expect(mergeWorkspace(account, '{oops', starters)).toBe(account);
  });
});

describe('safePath', () => {
  it('keeps pages inside the app and refuses other sites', () => {
    expect(safePath('/studies/new?draft=1&step=3')).toBe('/studies/new?draft=1&step=3');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '', null, undefined]) {
      expect(safePath(bad)).toBe('/studies');
    }
  });
});
