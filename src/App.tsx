import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { IntroOverlay } from './components/IntroOverlay';
import { Layout } from './components/Layout';
import { AnalysisPage } from './pages/AnalysisPage';
import { FieldingPage } from './pages/FieldingPage';
import { HelpPage } from './pages/HelpPage';
import { LandingPage } from './pages/LandingPage';
import { PricingPage } from './pages/PricingPage';
import { StartPage } from './pages/StartPage';
import { TourPage } from './pages/TourPage';
import { AuthCallbackPage, BillingDonePage, SignInPage } from './pages/AuthPages';
import { PrivacyPage, TermsPage } from './pages/LegalPages';
import { MemoPage } from './pages/MemoPage';
import { MemosPage } from './pages/MemosPage';
import { NewStudyPage } from './pages/NewStudyPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PackagingLabPage } from './pages/PackagingLabPage';
import { ScenariosPage } from './pages/ScenariosPage';
import { SettingsPage } from './pages/SettingsPage';
import { AboutPage } from './pages/AboutPage';
import { ChangelogPage } from './pages/ChangelogPage';
import { StudiesPage } from './pages/StudiesPage';
import { SurveyPage } from './pages/SurveyPage';
import { useOnboarding } from './store/onboarding';
import { useStore } from './store/useStore';

function StudyRedirect() {
  const { id } = useParams();
  const study = useStore((s) => s.studies.find((x) => x.id === id));
  if (!study) return <NotFoundPage what="study" />;
  if (study.status === 'draft') return <Navigate to={`/studies/new?draft=${study.id}`} replace />;
  return <Navigate to={`/studies/${study.id}/${study.status === 'fielding' ? 'fielding' : 'analysis'}`} replace />;
}

export default function App() {
  const setIntroOpen = useStore((s) => s.setIntroOpen);
  const welcomed = useOnboarding((s) => s.welcomed);
  const setWelcomed = useOnboarding((s) => s.setWelcomed);
  const { pathname } = useLocation();
  const inApp = /^\/(studies|lab|scenarios|memos|settings)(\/|$)/.test(pathname);
  useEffect(() => {
    if (!inApp || welcomed) return;
    // People who came for the example or to write a survey are already at work. A welcome later would only interrupt them.
    if (/^\/studies\/(new|.+\/(analysis|fielding))$/.test(pathname)) setWelcomed(true);
    else setIntroOpen(true);
  }, [inApp, welcomed, pathname, setIntroOpen, setWelcomed]);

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
          <Route path="studies" element={<StudiesPage />} />
          <Route path="studies/new" element={<NewStudyPage />} />
          <Route path="studies/:id" element={<StudyRedirect />} />
          <Route path="studies/:id/analysis" element={<AnalysisPage />} />
          <Route path="studies/:id/fielding" element={<FieldingPage />} />
          <Route path="lab" element={<PackagingLabPage />} />
          <Route path="scenarios" element={<ScenariosPage />} />
          <Route path="memos" element={<MemosPage />} />
          <Route path="memos/:id" element={<MemoPage />} />
          <Route path="settings" element={<Navigate to="/settings/profile" replace />} />
          <Route path="settings/:tab" element={<SettingsPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      {inApp && <IntroOverlay />}
    </>
  );
}
