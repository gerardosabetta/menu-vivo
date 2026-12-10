import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import Phone from './Phone.tsx';
import Screen from './Screen.tsx';

const isScreen = window.location.pathname.replace(/\/+$/, '') === '/screen';

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isScreen ? <Screen /> : <Phone />}</StrictMode>,
);
