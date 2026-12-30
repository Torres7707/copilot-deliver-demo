import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/app.css';

async function enableMocking(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  const { worker } = await import('./mocks/browser');
  await worker.start({ onUnhandledFrame: 'bypass' });
}

const container = document.getElementById('root');

if (container !== null) {
  const root = createRoot(container);
  // MSW must be intercepting before the first request goes out, so the app is
  // rendered only once the service worker is ready.
  void enableMocking().then(() => {
    root.render(<App />);
  });
}
