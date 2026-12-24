import { beforeEach, describe, expect, it } from 'vitest';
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
