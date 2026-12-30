import { describe, expect, it } from 'vitest';
import { seedStudies } from '../data/seed';
import { mailto, outreach } from './outreach';
import { homeStage, hopedFor, projectStages, projectStatus } from './project';
import type { Study } from './types';

const full = seedStudies(0)[0];
const own = (patch: Partial<Study>): Study => ({ ...full, sample: false, pack: undefined, ...patch });
const notes = (s?: Study) => projectStages(s).map((x) => x.note);

describe('where a project stands', () => {
  it('starts a new project at Ask with nothing done', () => {
    expect(projectStages(undefined).every((s) => !s.done)).toBe(true);
    expect(notes(undefined)).toEqual(['Start here', 'Needs 50 answers', 'Optional', 'Needs a range']);
    expect(homeStage(own({ status: 'draft', responses: [] }))).toBe('ask');
  });

  it('counts towards 50 answers while it collects', () => {
    const s = own({ status: 'fielding', responses: full.responses.slice(0, 12) });
    expect(notes(s)).toEqual(['12 answers so far', '12 of 50 answers', 'Optional', 'Needs a range']);
    expect(homeStage(s)).toBe('ask');
    expect(projectStatus(s)).toBe('Collecting, 12 of 50 answers');
  });

  it('shows the range and the price once there is one, and follows a price the person chose', () => {
    expect(notes(own({}))).toEqual(['212 answers', '$51 to $105', 'Optional', '$75 a month']);
    expect(notes(own({ rec: { price: 89 } }))[3]).toBe('$89 a month');
    expect(homeStage(own({}))).toBe('range');
  });
});

describe('messages to send', () => {
  const link = 'https://example.test/s/acme-1234';
  it('carries the product, the description and the link, and reads well without a description', () => {
    const o = outreach({ product: 'Acme Pro', about: 'Invoicing for small studios.', link });
    expect(o.email).toContain('In short: Invoicing for small studios.');
    expect(o.email).not.toMatch(/\.\./);
    for (const text of [o.email, o.linkedin]) expect(text).toContain(link);
    expect(outreach({ product: 'Acme Pro', link }).email).not.toContain('In short');
  });
  it('splits the goal by company size into whole numbers that add up to it', () => {
    expect(hopedFor(50, { smb: 0.45, mid: 0.35, ent: 0.2 })).toEqual({ smb: 23, mid: 17, ent: 10 });
    for (const target of [50, 77, 200, 500]) {
      const h = hopedFor(target, { smb: 1 / 3, mid: 1 / 3, ent: 1 / 3 });
      expect(h.smb + h.mid + h.ent).toBe(target);
    }
  });
  it('makes a mail link that survives odd characters', () => {
    const o = outreach({ product: 'Q&A + Co?', link });
    const url = new URL(mailto(o));
    expect(url.searchParams.get('subject')).toBe('What should Q&A + Co? cost?');
    expect(url.searchParams.get('body')).toBe(o.email);
  });
});
