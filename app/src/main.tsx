import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/rubik';
// Theme fonts. The browser only downloads the ones the chosen theme uses.
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/libre-franklin';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import '@fontsource-variable/pixelify-sans';
import '@fontsource/cabin-sketch/latin-400.css';
import '@fontsource/cabin-sketch/latin-700.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/shrikhand/latin-400.css';
import '@fontsource-variable/nunito';
import '@fontsource/young-serif/latin-400.css';
import '@fontsource-variable/figtree';
import './styles.css';
import './themes.css';
import { App } from './App';
import { isNativeApp } from './api';
import { applyTheme, currentTheme } from './theme';

applyTheme(currentTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeApp()) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
