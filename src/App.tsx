import { Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ErrorScreen } from './components/ErrorScreen';
import { page, PageLoading } from './lib/page';
import { homeStage, NEW_PROJECT, projectHref } from './logic/project';
import { NotFoundPage } from './pages/NotFoundPage';
import { useStore } from './store/useStore';

// Each page loads when it is opened, so someone answering a survey never downloads the whole app.
const AboutPage = page(() => import('./pages/AboutPage'), 'AboutPage');
const AskPage = page(() => import('./pages/AskPage'), 'AskPage');
const AuthCallbackPage = page(() => import('./pages/AuthPages'), 'AuthCallbackPage');
const BillingDonePage = page(() => import('./pages/AuthPages'), 'BillingDonePage');
const SignInPage = page(() => import('./pages/AuthPages'), 'SignInPage');
const ChangelogPage = page(() => import('./pages/ChangelogPage'), 'ChangelogPage');
const ExamplePage = page(() => import('./pages/ExamplePage'), 'ExamplePage');
const HelpPage = page(() => import('./pages/HelpPage'), 'HelpPage');
const JoinPage = page(() => import('./pages/JoinPage'), 'JoinPage');
const LandingPage = page(() => import('./pages/LandingPage'), 'LandingPage');
const PrivacyPage = page(() => import('./pages/LegalPages'), 'PrivacyPage');
const TermsPage = page(() => import('./pages/LegalPages'), 'TermsPage');
const PackagesPage = page(() => import('./pages/PackagesPage'), 'PackagesPage');
const PricingPage = page(() => import('./pages/PricingPage'), 'PricingPage');
const ProjectsPage = page(() => import('./pages/ProjectsPage'), 'ProjectsPage');
const RangePage = page(() => import('./pages/RangePage'), 'RangePage');
const RecommendationPage = page(() => import('./pages/RecommendationPage'), 'RecommendationPage');
const SettingsPage = page(() => import('./pages/SettingsPage'), 'SettingsPage');
const SharedPage = page(() => import('./pages/SharedPage'), 'SharedPage');
const StartPage = page(() => import('./pages/StartPage'), 'StartPage');
const SurveyPage = page(() => import('./pages/SurveyPage'), 'SurveyPage');
const TextPage = page(() => import('./pages/TextPage'), 'TextPage');
const TourPage = page(() => import('./pages/TourPage'), 'TourPage');
const Layout = page(() => import('./components/Layout'), 'Layout');
const ProjectShell = page(() => import('./components/project'), 'ProjectShell');
const IntroOverlay = page(() => import('./components/IntroOverlay'), 'IntroOverlay');

/** The pages people move between while they work. Once the app is open, they load in the background. */
const NEXT = [ProjectShell, ProjectsPage, AskPage, RangePage, PackagesPage, RecommendationPage, ExamplePage];

/** A project opened without a stage goes to the one that needs attention. */
function ProjectHome() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const study = useStore((s) => s.studies.find((x) => x.id === id));
  if (id === 'new') return <Navigate to={NEW_PROJECT + search} replace />;
  if (!study) return <NotFoundPage what="project" />;
  return <Navigate to={projectHref(study.id, homeStage(study))} replace />;
}

/** Addresses from before studies became projects. People have them in bookmarks, emails and notifications. */
function OldStudy({ stage }: { stage?: 'ask' | 'range' }) {
  const { id = '' } = useParams();
  return <Navigate to={stage ? projectHref(id, stage) : projectHref(id)} replace />;
}
function OldNewStudy() {
  const [params] = useSearchParams();
  const draft = params.get('draft');
  return <Navigate to={draft ? projectHref(draft, 'ask') : NEW_PROJECT} replace />;
}
function OldLab({ compare }: { compare?: boolean }) {
  const [params] = useSearchParams();
  const studies = useStore((s) => s.studies);
  const asked = params.get('prefill');
  const own = [...studies].filter((s) => !s.sample).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const target = studies.find((s) => s.id === asked) ?? own ?? studies[0];
  return <Navigate to={target ? `${projectHref(target.id, 'packages')}${compare ? '?view=compare' : ''}` : '/projects'} replace />;
}
function OldMemo() {
  const { id = '' } = useParams();
  const memo = useStore((s) => s.memos.find((m) => m.id === id));
  const study = useStore((s) => s.studies.find((x) => x.id === memo?.studyId));
  if (!memo) return <NotFoundPage what="text" />;
  return <Navigate to={study ? `${projectHref(study.id, 'recommendation')}/text/${memo.id}` : `/texts/${memo.id}`} replace />;
}

export default function App() {
  const { pathname } = useLocation();
  const inApp = /^\/(projects|example|texts|settings|help)(\/|$)/.test(pathname);
  useEffect(() => {
    if (!inApp) return;
    const t = window.setTimeout(() => NEXT.forEach((p) => p.load()), 800);
    return () => window.clearTimeout(t);
  }, [inApp]);
  return (
    <ErrorScreen at={pathname}>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/s/:slug" element={<SurveyPage />} />
          <Route path="/r/:slug" element={<SharedPage />} />
          <Route path="/join/:token" element={<JoinPage />} />
          <Route index element={<LandingPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/start" element={<StartPage />} />
          <Route path="/tour" element={<TourPage />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/billing/done" element={<BillingDonePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/changelog" element={<ChangelogPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route element={<Layout />}>
            <Route path="projects" element={<ProjectsPage />} />
            <Route path="projects/:id" element={<ProjectHome />} />
            <Route path="projects/:id" element={<ProjectShell />}>
              <Route path="ask" element={<AskPage />} />
              <Route path="range" element={<RangePage />} />
              <Route path="packages" element={<PackagesPage />} />
              <Route path="recommendation" element={<RecommendationPage />} />
              <Route path="recommendation/text/:textId" element={<TextPage />} />
            </Route>
            <Route path="example" element={<ExamplePage />} />
            <Route path="texts/:textId" element={<TextPage />} />
            <Route path="settings" element={<Navigate to="/settings/profile" replace />} />
            <Route path="settings/:tab" element={<SettingsPage />} />
            <Route path="help" element={<HelpPage />} />

            <Route path="studies" element={<Navigate to="/projects" replace />} />
            <Route path="studies/new" element={<OldNewStudy />} />
            <Route path="studies/:id" element={<OldStudy />} />
            <Route path="studies/:id/analysis" element={<OldStudy stage="range" />} />
            <Route path="studies/:id/fielding" element={<OldStudy stage="ask" />} />
            <Route path="lab" element={<OldLab />} />
            <Route path="scenarios" element={<OldLab compare />} />
            <Route path="memos" element={<Navigate to="/projects" replace />} />
            <Route path="memos/:id" element={<OldMemo />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
      <Suspense fallback={null}>{inApp && <IntroOverlay />}</Suspense>
    </ErrorScreen>
  );
}
