import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';

// Keep Chrome's install prompt so Android setup can show an "Install BO" button.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as unknown as { __bip: Event }).__bip = e; window.dispatchEvent(new Event('bo-bip')); });

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

if ('serviceWorker' in navigator && !location.search.includes('demo')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined); });
}
