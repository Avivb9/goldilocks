import { beforeEach, describe, expect, it } from 'vitest';
import { saveOption, setToday } from '../logic/pack';
import type { VWResponse } from '../logic/types';
import { useStore } from './useStore';

const answer = (id: string, source: VWResponse['source']): VWResponse => ({
  id, source, segment: 'mid', tooCheap: 20, cheap: 40, expensive: 80, tooExpensive: 120, submittedAt: '2026-01-01T00:00:00.000Z',
});
const study = (id: string) => useStore.getState().studies.find((s) => s.id === id)!;

describe('the workspace store', () => {
  beforeEach(() => useStore.setState(useStore.getInitialState(), true));

  it('refuses an import into a sample study', () => {
    const before = study('ent-addons').responses.length;
    expect(useStore.getState().addResponses('ent-addons', [answer('a', 'import')])).toBe(false);
    expect(study('ent-addons').responses).toHaveLength(before);
  });

  it('makes a duplicate of a sample a real, unpublished draft', () => {
    useStore.getState().updateStudy('pro-q3', { live: true });
    const id = useStore.getState().duplicateStudy('pro-q3')!;
    expect(study(id)).toMatchObject({ sample: false, live: false, status: 'draft', responses: [] });
    expect(useStore.getState().addResponses(id, [answer('a', 'panel')])).toBe(false);
    expect(useStore.getState().addResponses(id, [answer('a', 'import')])).toBe(true);
  });

  it('keeps today’s price the same in the plans and the recommendation', () => {
    const st = useStore.getState();
    st.updateRecommendation('pro-q3', { currentPrice: 85 });
    expect(study('pro-q3').pack!.today[1].price).toBe(85);
    st.updatePack('pro-q3', (p) => setToday(p!, p!.today.map((x) => (x.id === 'pro' ? { ...x, price: 69 } : x))));
    expect(study('pro-q3').rec!.currentPrice).toBe(69);
    // A project without plans is left alone.
    st.updateRecommendation('ent-addons', { currentPrice: 40 });
    expect(study('ent-addons').pack).toBeUndefined();
  });

  it('keeps plans in a copy and options you saved when the samples come back', () => {
    const st = useStore.getState();
    st.updatePack('pro-q3', (p) => saveOption(p!, 'My idea', ''));
    const id = st.duplicateStudy('pro-q3')!;
    expect(study(id).pack!.options.map((o) => o.name)).toContain('My idea');
    useStore.getState().resetSampleData();
    expect(study('pro-q3').pack!.options.map((o) => o.name)).toContain('My idea');
    expect(study('pro-q3').pack!.options).toHaveLength(3);
  });

  it('restores the samples without touching your own work', () => {
    const st = useStore.getState();
    const id = st.duplicateStudy('pro-q3')!;
    st.updateSettings('profile', { name: 'Test Person' });
    st.deleteStudy('ent-addons');
    useStore.getState().resetSampleData();
    expect(study(id)).toBeTruthy();
    expect(study('ent-addons')).toBeTruthy();
    expect(useStore.getState().settings.profile.name).toBe('Test Person');
  });
});
