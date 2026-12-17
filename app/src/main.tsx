import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/rubik';
// Theme fonts. The browser only downloads the ones the chosen theme uses.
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
import '@fontsource/lobster/latin-400.css';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/rye/latin-400.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/audiowide/latin-400.css';
import '@fontsource-variable/exo-2';
import '@fontsource/bangers/latin-400.css';
import '@fontsource/comic-neue/latin-400.css';
import '@fontsource/comic-neue/latin-700.css';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/share-tech-mono/latin-400.css';
import '@fontsource/sancreek/latin-400.css';
import '@fontsource/limelight/latin-400.css';
import '@fontsource-variable/josefin-sans';
import '@fontsource/righteous/latin-400.css';
import '@fontsource/pirata-one/latin-400.css';
import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/im-fell-english/latin-400-italic.css';
import '@fontsource/unifrakturmaguntia/latin-400.css';
import '@fontsource-variable/eb-garamond';
import '@fontsource-variable/cinzel';
import '@fontsource-variable/fredoka';
import '@fontsource/permanent-marker/latin-400.css';
import '@fontsource/creepster/latin-400.css';
import '@fontsource/kavoon/latin-400.css';
import '@fontsource/special-elite/latin-400.css';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource/bungee/latin-400.css';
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
