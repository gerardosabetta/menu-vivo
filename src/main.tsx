import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import Phone from './Phone.tsx';
import Screen from './Screen.tsx';
import AdminGate from './admin/AdminGate.tsx';
import { ToastProvider } from './components/Toasts.tsx';
import { MotionConfig } from 'motion/react';
import { T } from './lib/motion';
import { I18nProvider } from './lib/i18n';

const path = window.location.pathname.replace(/\/+$/, '');
const Page = path === '/screen' ? Screen : path === '/admin' ? AdminGate : Phone;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <MotionConfig reducedMotion="user" transition={T.move}>
        <ToastProvider>
          <Page />
        </ToastProvider>
      </MotionConfig>
    </I18nProvider>
  </StrictMode>,
);
