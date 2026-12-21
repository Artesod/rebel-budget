/**
 * Registers public/service-worker.js so the installed app opens without a signal.
 *
 * Production builds only: in development a saved copy of the app would hide your
 * latest changes. Browsers also only allow service workers on HTTPS or localhost.
 */
export const registerServiceWorker = (): void => {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${process.env.PUBLIC_URL}/service-worker.js`).catch((error) => {
      console.warn('Service worker registration failed; the app still works online.', error);
    });
  });
};
