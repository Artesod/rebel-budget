import { useEffect, useState } from 'react';

/** Remembers that the user closed the iPhone install hint. */
export const INSTALL_HINT_DISMISSED_KEY = 'rebel-budget:install-hint-dismissed';

export type ShortcutAction = 'log' | 'talk';

/** The home screen long-press shortcuts open /?open=log or /?open=talk (see public/manifest.json). */
export const shortcutAction = (search: string): ShortcutAction | null => {
  const open = new URLSearchParams(search).get('open');
  return open === 'log' || open === 'talk' ? open : null;
};

/** iPhone, iPod, or iPad (iPadOS reports itself as a Mac with a touch screen). */
export const isIosDevice = (userAgent: string, platform: string, maxTouchPoints: number): boolean =>
  /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);

/** True when running as the installed home screen app rather than in a browser tab. */
export const isStandalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Show the "Add to Home Screen" hint only on iOS, in the browser, until it's dismissed. */
export const shouldShowInstallHint = (): boolean => {
  if (isStandalone()) return false;
  if (!isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints ?? 0)) return false;
  try {
    return localStorage.getItem(INSTALL_HINT_DISMISSED_KEY) !== '1';
  } catch {
    return true;
  }
};

/** Whether the browser thinks it has a network connection. */
export const useOnline = (): boolean => {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
};
