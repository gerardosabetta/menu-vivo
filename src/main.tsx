import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import Phone from './Phone.tsx';
import Screen from './Screen.tsx';
import Admin from './admin/Admin.tsx';

const path = window.location.pathname.replace(/\/+$/, '');
const Page = path === '/screen' ? Screen : path === '/admin' ? Admin : Phone;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
