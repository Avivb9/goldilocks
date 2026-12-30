import { describe, expect, it } from 'vitest';
import { changes, intoStudy, joinCopies, joinLists, joinTexts, lighter, readable, same, sharedCopy, withParts, type Copy } from './team';
import type { Memo, Pack, PackOption, Plan, Study, VWResponse } from './types';

const plan = (id: string, price: number, features: string[] = []): Plan => ({ id, name: id, price, seatLimit: null, features });
const option = (id: string, price: number): PackOption => ({ id, name: id, note: '', plans: [plan('p1', price)], createdAt: 'a', updatedAt: 'a' });
const answer = (id: string): VWResponse => ({ id, segment: 'mid', tooCheap: 1, cheap: 2, expensive: 3, tooExpensive: 4, submittedAt: 'a', source: 'import' }) as VWResponse;
const memo = (id: string, content: string): Memo => ({ id, title: 'For Dana', scenarioId: '', studyId: 's1', content, createdAt: 'a', updatedAt: 'a', author: 'Ana', status: 'draft' });
const pack = (over: Partial<Pack> = {}): Pack => ({
  features: [{ id: 'sso', name: 'SSO' }],
  today: [plan('p1', 10), plan('p2', 40, ['sso'])],
  surveyed: 'p2',
  options: [option('o1', 12)],
  compare: [],
  market: {},
  ...over,
});
const study = (over: Partial<Study> = {}): Study =>
  ({
    id: 's1', slug: 'harbor', name: 'Harbor', product: 'Harbor Pro', description: '', currency: 'USD', billing: 'monthly', status: 'fielding', owner: 'Ana',
    createdAt: 'a', updatedAt: 'a', segmentMix: { smb: 1, mid: 0, ent: 0 }, targetResponses: 50, questions: { tooCheap: 'q', cheap: 'q', expensive: 'q', tooExpensive: 'q' },
    responses: [answer('csv-1'), answer('s1-r1')], anchors: {}, rec: { price: 24 }, pack: pack(), ...over,
  }) as Study;

const base = sharedCopy(study(), [memo('m1', 'one')]);
const edit = (over: Partial<Study>, memos = [memo('m1', 'one')]) => sharedCopy(study(over), memos);
const join = (mine: Copy, theirs: Copy, from = base) => joinCopies(from, mine, theirs);

describe('the shared copy', () => {
  it('leaves out what is personal and what comes from the survey link', () => {
    const c = sharedCopy(study({ team: { id: 't', role: 'owner', version: 3 }, pack: pack({ draft: [plan('p1', 99)], opened: 'o1', compare: ['o1'] }) }), [memo('m1', 'one'), { ...memo('m2', 'x'), studyId: 'other' }]);
    expect(Object.keys(c)).not.toEqual(expect.arrayContaining(['team']));
    expect(c.pack).toEqual(expect.not.objectContaining({ draft: expect.anything(), opened: expect.anything(), compare: expect.anything() }));
    expect((c.responses as VWResponse[]).map((r) => r.id)).toEqual(['csv-1']);
    expect((c.memos as Memo[]).map((m) => m.id)).toEqual(['m1']);
  });

  it('sees no change in the order of keys, or in a trip to the server and back', () => {
    expect(same({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1, d: undefined })).toBe(true);
    expect(changes(base, edit({ updatedAt: 'later' }))).toEqual({});
    expect(changes(lighter(base), base)).toEqual({});
  });

  it('names only the parts that changed, and says when one is gone', () => {
    expect(Object.keys(changes(base, edit({ rec: { price: 30 } })))).toEqual(['rec']);
    expect(changes(base, edit({ rec: undefined }))).toEqual({ rec: null });
    expect(withParts(base, { rec: null })).not.toHaveProperty('rec');
    expect(Object.keys(changes(lighter(base), edit({ responses: [answer('csv-1'), answer('csv-2')] })))).toEqual(['responses']);
  });
});

describe('two people at the same time', () => {
  it('keeps both when they work on different things', () => {
    const { value, clashes } = join(edit({ rec: { price: 30 } }), edit({ rec: { price: 24, note: 'Hi' }, name: 'Harbor 2' }));
    expect(value).toMatchObject({ rec: { price: 30, note: 'Hi' }, name: 'Harbor 2' });
    expect(clashes).toEqual([]);
  });

  it('keeps this person’s version when both changed one thing, and says so', () => {
    const { value, clashes } = join(edit({ rec: { price: 30 } }), edit({ rec: { price: 28 } }));
    expect(value).toMatchObject({ rec: { price: 30 } });
    expect(clashes).toEqual(['rec.price']);
  });

  it('joins plans, features and options one by one', () => {
    const mine = edit({ pack: pack({ today: [plan('p1', 11), plan('p2', 40, ['sso'])], options: [option('o1', 12), option('o2', 15)] }) });
    const theirs = edit({ pack: pack({ features: [{ id: 'sso', name: 'SSO' }, { id: 'api', name: 'API' }], today: [plan('p1', 10), plan('p2', 40, ['sso', 'api'])], options: [option('o3', 19), option('o1', 12)] }) });
    const { value, clashes } = join(mine, theirs);
    const p = value.pack as Pack;
    expect(p.today).toEqual([plan('p1', 11), plan('p2', 40, ['sso', 'api'])]);
    expect(p.options.map((o) => o.id).sort()).toEqual(['o1', 'o2', 'o3']);
    expect(p.features.map((f) => f.id)).toEqual(['sso', 'api']);
    expect(clashes).toEqual([]);
  });

  it('lets a deleted option go, unless someone has worked on it since', () => {
    const without = edit({ pack: pack({ options: [] }) });
    expect((join(base, without).value.pack as Pack).options).toEqual([]);
    expect((join(without, base).value.pack as Pack).options).toEqual([]);
    const worked = edit({ pack: pack({ options: [option('o1', 14)] }) });
    expect((join(worked, without).value.pack as Pack).options).toHaveLength(1);
    expect((join(without, worked).value.pack as Pack).options).toHaveLength(1);
  });

  it('takes both adding and removing features of one plan', () => {
    const from = edit({ pack: pack({ today: [plan('p1', 10, ['a', 'b'])] }) });
    const mine = edit({ pack: pack({ today: [plan('p1', 10, ['b', 'c'])] }) });
    const theirs = edit({ pack: pack({ today: [plan('p1', 10, ['a', 'b', 'd'])] }) });
    expect(((join(mine, theirs, from).value.pack as Pack).today[0].features).sort()).toEqual(['b', 'c', 'd']);
  });

  it('keeps every imported answer once', () => {
    const mine = edit({ responses: [answer('csv-1'), answer('csv-2')] });
    const theirs = edit({ responses: [answer('csv-1'), answer('csv-3')] });
    expect((join(mine, theirs, lighter(base)).value.responses as VWResponse[]).map((r) => r.id).sort()).toEqual(['csv-1', 'csv-2', 'csv-3']);
    // Their copy may be known by its ids only. The answers here stay.
    expect(join(mine, lighter(base), lighter(base)).value.responses).toHaveLength(2);
  });

  it('keeps both versions when two people rewrote one paragraph', () => {
    const { value, clashes, both } = join(edit({}, [memo('m1', 'mine')]), edit({}, [memo('m1', 'theirs')]));
    expect((value.memos as Memo[]).map((m) => m.content)).toEqual(['mine\n\ntheirs']);
    expect(clashes).toEqual([]);
    expect(both).toEqual(['memos.m1.content']);
  });

  it('joins lists that a form holds, such as plans', () => {
    expect(joinLists([plan('p1', 10)], [plan('p1', 12)], [plan('p1', 10), plan('p2', 40)])).toEqual([plan('p1', 12), plan('p2', 40)]);
  });

  it('ends with the same copy for both, whoever saves first', () => {
    const a = edit({ rec: { price: 30 }, name: 'A' });
    const b = edit({ rec: { price: 24, note: 'B' }, targetResponses: 80 });
    // Ana saves first. Ben joins her copy into his and saves. Ana then takes Ben's.
    const ben = join(b, a).value;
    const ana = join(a, ben, a).value;
    expect(same(ana, ben)).toBe(true);
    expect(ben).toMatchObject({ name: 'A', targetResponses: 80, rec: { price: 30, note: 'B' } });
  });
});

describe('a text that two people write in', () => {
  const base = ['# Price', '', 'Charge $24.', '', 'Most accept it.', '', 'Test it first.'].join('\n');
  const edit = (from: string, to: string) => base.replace(from, to);

  it('keeps changes to different paragraphs, and new ones', () => {
    expect(joinTexts(base, edit('$24', '$29'), edit('Test it first.', 'Test it for two weeks.')).text).toBe(edit('$24', '$29').replace('first.', 'for two weeks.'));
    expect(joinTexts(base, `${base}\n\nAna was here.`, edit('# Price', '# Our price'))).toEqual({ text: `${edit('# Price', '# Our price')}\n\nAna was here.`, both: false });
    expect(joinTexts(base, edit('Most accept it.\n\n', ''), edit('$24', '$29')).text).toBe(edit('$24', '$29').replace('Most accept it.\n\n', ''));
  });

  it('keeps both when the same paragraph was rewritten twice', () => {
    const { text, both } = joinTexts(base, edit('Charge $24.', 'Charge $29.'), edit('Charge $24.', 'Stay at $19.'));
    expect(both).toBe(true);
    expect(text).toBe(edit('Charge $24.', 'Charge $29.\n\nStay at $19.'));
  });

  it('loses no line that either of them wrote, whatever they did', () => {
    let seed = 7;
    const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      const from = Array.from({ length: r(7) }, (_, i) => `line ${i}`);
      const change = (who: string) => {
        const out = [...from];
        const wrote: string[] = [];
        for (let i = r(4); i > 0; i--) {
          const words = `${who} ${round} ${i}`;
          if (r(3) === 0 && out.length) out.splice(r(out.length), 1);
          else {
            out.splice(r(out.length + 1), r(2), words);
            wrote.push(words);
          }
        }
        return { out, wrote: wrote.filter((w) => out.includes(w)) };
      };
      const [a, b] = [change('ana'), change('ben')];
      const lines = joinTexts(from.join('\n'), a.out.join('\n'), b.out.join('\n')).text.split('\n');
      expect(lines).toEqual(expect.arrayContaining([...a.wrote, ...b.wrote]));
      // Nothing that both left alone goes missing or appears twice.
      for (const l of from) if (a.out.includes(l) && b.out.includes(l)) expect(lines.filter((x) => x === l)).toHaveLength(1);
    }
  });
});

describe('putting it back into a project', () => {
  it('keeps answers from the link and what this person is trying out', () => {
    const before = study({ pack: pack({ draft: [plan('p1', 99)], opened: 'o1', compare: ['o1', 'gone'] }) });
    const { study: s, memos } = intoStudy(withParts(base, { name: 'New' }), before, 's1', 'later');
    expect(s).toMatchObject({ id: 's1', name: 'New', updatedAt: 'later' });
    expect(s.responses.map((r) => r.id)).toEqual(['csv-1', 's1-r1']);
    expect(s.pack).toMatchObject({ draft: [{ price: 99 }], opened: 'o1', compare: ['o1'] });
    expect(memos).toHaveLength(1);
    expect(changes(base, sharedCopy({ ...s, name: 'Harbor' }, memos))).toEqual({});
  });

  it('opens a project someone joins for the first time', () => {
    const { study: s } = intoStudy(base, undefined, 's1', 'now');
    expect(s.pack).toMatchObject({ compare: [] });
    expect(s.pack).not.toHaveProperty('draft');
  });

  it('refuses a copy it could not show', () => {
    expect(readable(base)).toBe(true);
    for (const bad of [{ name: 7 }, { status: 'x' }, { questions: null }, { responses: {} }, { pack: { today: [] } }, { targetResponses: '5' }]) expect(readable({ ...base, ...bad })).toBe(false);
  });
});
