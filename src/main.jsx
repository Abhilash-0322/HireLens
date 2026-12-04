import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App.jsx';
import LandingPage from './pages/LandingPage.jsx';

const isAppRoute = window.location.pathname === '/app' || window.location.pathname.startsWith('/app/');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAppRoute ? <App /> : <LandingPage />}
  </StrictMode>,
);