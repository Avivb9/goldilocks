import { describe, expect, it } from 'vitest';
import { seedStudies } from '../data/seed';
import { acceptsResponses, canSimulate, separateSampleData } from './sample';
import type { Study, VWResponse } from './types';

const answer = (id: string, source: VWResponse['source']): VWResponse => ({
  id, source, segment: 'mid', tooCheap: 20, cheap: 40, expensive: 80, tooExpensive: 120, submittedAt: '2026-01-01T00:00:00.000Z',
});
// How a workspace looked before samples were marked: no flag, and shipped answers stored as link answers.
const legacy = () =>
  seedStudies(0).map(({ sample: _sample, ...s }) => ({ ...s, responses: s.responses.map((r) => ({ ...r, source: 'link' as const })) }) as Study);

describe('sample and real answers stay apart', () => {
  it('marks every shipped study as a sample', () => {
    expect(seedStudies(0).every((s) => s.sample)).toBe(true);
  });

  it('simulates only samples that are collecting answers', () => {
    expect(canSimulate({ sample: true, status: 'fielding' })).toBe(true);
    expect(canSimulate({ status: 'fielding' })).toBe(false);
    expect(canSimulate({ sample: true, live: true, status: 'fielding' })).toBe(false);
    expect(canSimulate({ sample: true, status: 'completed' })).toBe(false);
  });

  it('refuses imports into a sample and simulated answers into a real study', () => {
    expect(acceptsResponses({ sample: true }, [answer('a', 'panel')])).toBe(true);
    expect(acceptsResponses({ sample: true }, [answer('a', 'import')])).toBe(false);
    expect(acceptsResponses({ sample: true }, [answer('a', 'panel'), answer('b', 'link')])).toBe(false);
    expect(acceptsResponses({}, [answer('a', 'import'), answer('b', 'link')])).toBe(true);
    expect(acceptsResponses({}, [answer('a', 'panel')])).toBe(false);
  });
});

describe('separateSampleData', () => {
  it('flags sample studies in a workspace saved before the flag existed', () => {
    expect(separateSampleData(legacy()).map((s) => s.sample)).toEqual([true, true, true]);
  });

  it('does not flag a sample draft that was launched to a real link', () => {
    const studies = legacy().map((s) => (s.id === 'starter-tier' ? { ...s, live: true } : s));
    expect(separateSampleData(studies).find((s) => s.id === 'starter-tier')!.sample).toBeFalsy();
  });

  it('moves imported answers into their own study without losing any', () => {
    const mixed = legacy().map((s) => (s.id === 'ent-addons' ? { ...s, responses: [...s.responses, answer('x', 'import'), answer('y', 'import')] } : s));
    const fixed = separateSampleData(mixed);
    const own = fixed.find((s) => s.id === 'ent-addons-imported')!;
    expect(own.responses.map((r) => r.id)).toEqual(['x', 'y']);
    expect(own.sample).toBe(false);
    expect(fixed.find((s) => s.id === 'ent-addons')!.responses.every((r) => r.source === 'panel')).toBe(true);
    expect(separateSampleData(fixed)).toEqual(fixed);
  });
});
