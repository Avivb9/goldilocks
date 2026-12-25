import { Link, useSearchParams } from 'react-router-dom';
import { useProject } from '../components/project';
import { ExampleMarket, Segmented } from '../components/ui';
import { projectHref } from '../logic/project';
import { PackagingLabPage } from './PackagingLabPage';
import { ScenariosPage } from './ScenariosPage';

/** Plans and options. Until it reads the project's own buyers, every figure here is marked as an example. */
export function PackagesPage() {
  const study = useProject();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'compare' ? 'compare' : 'try';
  if (!study) return null;
  return (
    <ExampleMarket.Provider value>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b border-line pb-6">
        <p className="max-w-[68ch] text-[15px] leading-relaxed text-ink-2">
          <strong className="font-semibold text-ink">Example market.</strong> Every figure here comes from 2,000 invented buyers, not from your answers. Use it to see how plans pull on each other. Your{' '}
          <Link to={projectHref(study.id, 'recommendation')} className="font-semibold text-pine underline underline-offset-4">
            recommendation
          </Link>{' '}
          uses only your survey.
        </p>
        <Segmented
          value={view}
          onChange={(v) => setParams(v === 'compare' ? { view: v } : {}, { replace: true })}
          options={[
            { value: 'try', label: 'Try plans' },
            { value: 'compare', label: 'Compare options' },
          ]}
        />
      </div>
      {view === 'compare' ? <ScenariosPage projectId={study.id} /> : <PackagingLabPage projectId={study.id} />}
    </ExampleMarket.Provider>
  );
}
