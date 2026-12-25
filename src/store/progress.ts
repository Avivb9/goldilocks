import { projectHref } from '../logic/project';
import type { Study } from '../logic/types';
import { useStore } from './useStore';

/** Leaves a note under the bell when a project passes half its target or reaches it, if the person wants those. */
export function announceProgress(study: Study, before: number, total: number) {
  const st = useStore.getState();
  const prefs = st.settings.notifications;
  const half = Math.ceil(study.targetResponses / 2);
  if (before < half && total >= half && total < study.targetResponses && prefs.milestones) {
    st.notify({
      title: `${study.name} is halfway there`,
      body: `${total} of ${study.targetResponses} answers collected.`,
      href: projectHref(study.id, 'ask'),
      kind: 'study',
    });
  }
  if (before < study.targetResponses && total >= study.targetResponses && prefs.completed) {
    st.notify({
      title: `${study.name} reached ${study.targetResponses} answers`,
      body: `${study.sample ? 'Sample survey' : 'Survey'} closed. The result is ready.`,
      href: projectHref(study.id, 'range'),
      kind: 'study',
    });
  }
}
