import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/geist/500.css";
import "@fontsource/geist/600.css";
import "@fontsource/geist/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/400-italic.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import App from './App';
import './styles/styles.css';
import { registerPwaServiceWorker } from './presentation/utils/pwaReload';

registerPwaServiceWorker(() => {
  window.dispatchEvent(new CustomEvent('pw-sw-update'));
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
