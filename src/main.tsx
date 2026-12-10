import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { configureSync, initCloud } from './lib/cloud';
import { useOnboarding } from './store/onboarding';
import { useStore } from './store/useStore';

configureSync([
  { key: 'goldilocks-workspace-v2', store: useStore },
  { key: 'goldilocks-onboarding-v1', store: useOnboarding },
]);
initCloud();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
