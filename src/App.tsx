import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { IntroOverlay } from './components/IntroOverlay';
import { Layout } from './components/Layout';
import { ProjectShell } from './components/project';
import { homeStage, NEW_PROJECT, projectHref } from './logic/project';
import { AboutPage } from './pages/AboutPage';
import { AskPage } from './pages/AskPage';
import { AuthCallbackPage, BillingDonePage, SignInPage } from './pages/AuthPages';
import { ChangelogPage } from './pages/ChangelogPage';
import { ExamplePage } from './pages/ExamplePage';
import { HelpPage } from './pages/HelpPage';
import { LandingPage } from './pages/LandingPage';
import { PrivacyPage, TermsPage } from './pages/LegalPages';
import { NotFoundPage } from './pages/NotFoundPage';
import { PackagesPage } from './pages/PackagesPage';
import { PricingPage } from './pages/PricingPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { RangePage } from './pages/RangePage';
import { RecommendationPage } from './pages/RecommendationPage';
import { SettingsPage } from './pages/SettingsPage';
import { StartPage } from './pages/StartPage';
import { SurveyPage } from './pages/SurveyPage';
import { TextPage } from './pages/TextPage';
import { TourPage } from './pages/TourPage';
import { useStore } from './store/useStore';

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
  return (
    <>
      <Routes>
        <Route path="/s/:slug" element={<SurveyPage />} />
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
      {inApp && <IntroOverlay />}
    </>
  );
}
