import React, { useState } from 'react';
import { INSTALL_HINT_DISMISSED_KEY, shouldShowInstallHint, useOnline } from '../../lib/pwa';
import { useServerSlow } from '../../lib/serverStatus';

/** Shown while there's no connection. The app still opens, but nothing can load or save. */
export const OfflineNote: React.FC = () => {
  const online = useOnline();
  if (online) return null;
  return (
    <p className="pet-notice" role="status">
      You're offline. Your expenses can't load or save until you're back online.
    </p>
  );
};

/**
 * Shown while any request has taken more than 3 s: on the free host the server
 * sleeps when idle and needs up to a minute to wake. Fixed to the top of the
 * screen so it also appears on the loading and sign-in screens.
 */
export const ServerWakeNote: React.FC = () => {
  const slow = useServerSlow();
  const online = useOnline();
  if (!slow || !online) return null;
  return (
    <p className="pet-notice pet-notice--toast" role="status">
      Waking up the server. This can take up to a minute.
    </p>
  );
};

/** iPhones never offer to install web apps, so explain how once, in the browser only. */
export const InstallHint: React.FC = () => {
  const [visible, setVisible] = useState(shouldShowInstallHint);
  if (!visible) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(INSTALL_HINT_DISMISSED_KEY, '1');
    } catch {
      // Storage blocked: the hint just comes back next visit.
    }
    setVisible(false);
  };

  return (
    <div className="pet-notice pet-notice--hint" role="note">
      <p>
        Add Rebel Budget to your Home Screen: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
      </p>
      <button type="button" className="pet-textbutton" onClick={dismiss}>
        Dismiss
      </button>
    </div>
  );
};
