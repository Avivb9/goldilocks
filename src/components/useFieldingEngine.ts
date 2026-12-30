import { useEffect } from 'react';
import { nextRespondent } from '../logic/panel';
import { projectHref } from '../logic/project';
import { canSimulate } from '../logic/sample';
import { useStore } from '../store/useStore';

/**
 * Sample panel: responses trickle into the sample studies that are fielding while the app is open.
 * Only studies marked as samples are touched. A person's own study never receives a simulated answer.
 * Arrival is bursty like a real panel: most ticks bring nothing or one response.
 */
export function useFieldingEngine() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const st = useStore.getState();
      for (const s of st.studies) {
        if (!canSimulate(s)) continue;
        const r = Math.random();
        const k = r < 0.42 ? 0 : r < 0.88 ? 1 : r < 0.97 ? 2 : 3;
        const have = s.responses.length;
        const n = Math.min(k, s.targetResponses - have);
        if (n <= 0 && have < s.targetResponses) continue;
        if (n > 0) {
          const fresh = Array.from({ length: n }, (_, i) => nextRespondent(s.id, have + i, s.segmentMix, s.anchors));
          st.addResponses(s.id, fresh);
        }
        const total = have + Math.max(0, n);
        if (total >= s.targetResponses) {
          st.completeStudy(s.id);
          // Only the example fills by itself, so it is only news to someone who is looking at it.
          if (window.location.pathname.startsWith(`/projects/${s.id}/`)) st.toast(`${s.name} reached ${total} answers`, 'success', {
            label: 'See the result',
            href: projectHref(s.id, 'range'),
          });
        }
      }
      timer = setTimeout(tick, 700 + Math.random() * 900);
    };
    timer = setTimeout(tick, 1200);
    return () => clearTimeout(timer);
  }, []);
}
