import { describe, expect, it } from 'vitest';
import { parseResponsesCsv, responsesToCsv } from './csv';
import { askedFrom, knownFeatures, learnFeatures, newPlan, startPack, withAsked } from './pack';
import { ASSUMED, featureShares } from './packModel';

const opts = { defaultSegment: 'mid' as const, idPrefix: 'x' };
const file = `tooCheap,cheap,expensive,tooExpensive,segment,must,extra
10,20,30,40,SMB,SSO; Audit log,API access
11,21,31,41,SMB,sso,
12,22,32,42,Enterprise,,None`;

describe('features in an imported file', () => {
  it('reads both columns, whatever the capitals, and nobody picking none counts as an answer', () => {
    const r = parseResponsesCsv(file, opts);
    expect(r.guessed).toBe(false);
    expect(r.features).toEqual(['SSO', 'Audit log', 'API access']);
    expect(r.valid.map((v) => [v.must, v.extra])).toEqual([[['SSO', 'Audit log'], ['API access']], [['sso'], []], [[], []]]);
  });

  it('reads the questions as survey tools export them', () => {
    const r = parseResponsesCsv('Too cheap,Bargain,Expensive,Too expensive,Which of these must be included?,Which would you pay extra for?\n10,20,30,40,"SSO, API","Audit log"', opts);
    expect(r.mapping.must).toBe('Which of these must be included?');
    expect(r.mapping.extra).toBe('Which would you pay extra for?');
    expect(r.valid[0].must).toEqual(['SSO', 'API']);
  });

  it('treats an empty column as a question nobody was asked', () => {
    const r = parseResponsesCsv('tooCheap,cheap,expensive,tooExpensive,must,extra\n10,20,30,40,,', opts);
    expect(r.valid[0].must).toBeUndefined();
    expect(r.features).toEqual([]);
  });

  it('matches names to the plans, adds new ones, and survives an export and import', () => {
    const r = parseResponsesCsv(file, opts);
    const pack = { ...startPack([newPlan({ id: 'p', name: 'Pro', price: 25 })], 'p', 30), features: [{ id: 'sso', name: 'SSO' }, { id: 'old', name: 'Old one' }] };
    const learned = learnFeatures({ pack }, r.features, r.valid);
    expect(learned.pack!.features.map((f) => [f.id, !!f.asked])).toEqual([['sso', true], ['old', false], ['audit-log', true], ['api-access', true]]);
    expect(learned.answers[0].must).toEqual(['sso', 'audit-log']);
    const again = parseResponsesCsv(responsesToCsv(learned.answers, knownFeatures({ pack: learned.pack, asks: learned.asks })), opts);
    expect(again.valid.map((v) => v.must)).toEqual([['SSO', 'Audit log'], ['SSO'], []]);
  });

  it('remembers the features of a file until someone enters their plans', () => {
    const r = parseResponsesCsv(file, opts);
    const learned = learnFeatures({}, r.features, r.valid);
    expect(learned.pack).toBeUndefined();
    const pack = withAsked(startPack([newPlan({ id: 'p', name: 'Pro', price: 25 })], 'p', 30), learned.asks);
    const shares = featureShares(learned.answers, pack.features);
    expect(shares['sso']).toMatchObject({ must: 2 / 3, extra: 0, asked: 3, mustKind: 'measured' });
  });
});

describe('features in a survey', () => {
  it('counts a feature nobody picked as measured, not assumed', () => {
    const answers = [{ id: 'a', segment: 'smb' as const, tooCheap: 1, cheap: 2, expensive: 3, tooExpensive: 4, submittedAt: '', source: 'link' as const, must: [], extra: ['api'] }];
    const shares = featureShares(answers, [{ id: 'sso', name: 'SSO', asked: true }, { id: 'later', name: 'Added later' }]);
    expect(shares['sso']).toMatchObject({ must: 0, extra: 0, mustKind: 'measured' });
    expect(shares['later']).toMatchObject({ must: ASSUMED.must, mustKind: 'assumed' });
  });

  it('keeps the id when a name is already in the plans', () => {
    const pack = { ...startPack([newPlan({ id: 'p', name: 'Pro', price: 25 })], 'p', 30), features: [{ id: 'f-1', name: 'Single sign-on' }] };
    expect(askedFrom({ pack }, ['single sign-on', 'API', 'api', ''])).toEqual([{ id: 'f-1', name: 'single sign-on' }, { id: 'api', name: 'API' }]);
  });
});
