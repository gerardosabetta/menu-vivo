import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import Phone from './Phone.tsx';
import Screen from './Screen.tsx';
import AdminGate from './admin/AdminGate.tsx';
import { ToastProvider } from './components/Toasts.tsx';

const path = window.location.pathname.replace(/\/+$/, '');
const Page = path === '/screen' ? Screen : path === '/admin' ? AdminGate : Phone;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <Page />
    </ToastProvider>
  </StrictMode>,
);
