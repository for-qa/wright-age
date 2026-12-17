import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import "@fontsource/playfair-display/600.css";
import "@fontsource/playfair-display/700.css";
import "@fontsource/playfair-display/400-italic.css";
import "@fontsource/playfair-display/700-italic.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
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
