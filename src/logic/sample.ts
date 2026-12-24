import type { Study, VWResponse } from './types';

/** Studies that ship with the app. Their answers are simulated. */
export const SAMPLE_STUDY_IDS = ['pro-q3', 'ent-addons', 'starter-tier'];

export const SAMPLE_IMPORT_BLOCKED = 'This is sample data. Create your own project to import your answers.';

/** Early versions stored the shipped answers as if they came from a survey link, so their ids are the tell. */
const isSimulated = (r: Pick<VWResponse, 'id' | 'source'>) => r.source === 'panel' || /^(pro|ent)-r\d+$/.test(r.id);

/** The rule that keeps the two apart: samples take simulated answers only, real studies take real answers only. */
export function acceptsResponses(study: Pick<Study, 'sample'>, responses: Pick<VWResponse, 'source'>[]): boolean {
  return responses.every((r) => (r.source === 'panel') === !!study.sample);
}

/** Only a sample study that is collecting answers, and was never published to a real link, may be simulated. */
export function canSimulate(study: Pick<Study, 'sample' | 'live' | 'status'>): boolean {
  return !!study.sample && !study.live && study.status === 'fielding';
}

/**
 * Repairs workspaces saved before samples were marked. Flags the sample studies (and any older local
 * study that was filled with simulated answers) and moves any real
 * answers that were imported into one out to a study of their own, so nothing a person added is lost.
 * Safe to run on every load.
 */
export function separateSampleData(studies: Study[]): Study[] {
  const out: Study[] = [];
  const rescued: Study[] = [];
  for (const s of studies) {
    const sample = s.sample ?? (!s.live && (SAMPLE_STUDY_IDS.includes(s.id) || s.responses.some(isSimulated)));
    if (!sample) {
      out.push(s);
      continue;
    }
    const real = s.responses.filter((r) => !isSimulated(r));
    const responses = s.responses.filter(isSimulated).map((r) => (r.source === 'panel' ? r : { ...r, source: 'panel' as const }));
    out.push({ ...s, sample: true, responses });
    if (real.length) {
      const id = `${s.id}-imported`;
      const earlier = studies.find((x) => x.id === id);
      if (earlier) {
        const known = new Set(earlier.responses.map((r) => r.id));
        rescued.push({ ...earlier, responses: [...earlier.responses, ...real.filter((r) => !known.has(r.id))] });
      } else {
        rescued.push({
          ...s,
          id,
          slug: `${s.slug}-imported`,
          name: `Your imported answers (${s.name})`,
          description: 'Answers you imported into a sample study. We moved them here so they stay separate from simulated ones.',
          status: 'completed',
          sample: false,
          live: false,
          owner: '',
          responses: real,
        });
      }
    }
  }
  const ids = new Set(rescued.map((s) => s.id));
  return [...rescued, ...out.filter((s) => !ids.has(s.id))];
}
