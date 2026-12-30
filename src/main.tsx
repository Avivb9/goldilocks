import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { configureSync, initCloud } from './lib/cloud';
import { initPayments } from './lib/payments';
import { useOnboarding } from './store/onboarding';
import { DEFAULT_SCENARIO_IDS, SAMPLE_MEMO_ID } from './data/seed';
import { mergeWorkspace } from './store/mergeWorkspace';
import { useStore } from './store/useStore';

configureSync([
  {
    key: 'goldilocks-workspace-v2',
    store: useStore,
    merge: (remote, local) => mergeWorkspace(remote, local, { scenarios: DEFAULT_SCENARIO_IDS, memos: [SAMPLE_MEMO_ID] }),
  },
  { key: 'goldilocks-onboarding-v1', store: useOnboarding },
]);
initCloud();
initPayments();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
