import { useEffect, useState } from 'react';

/**
 * Notices when API requests are slow, so the app can say the server is waking
 * up. On Render's free plan the backend sleeps when idle, and the first request
 * after that can take up to a minute.
 */

/** A request still running after this long counts as slow. */
const SLOW_AFTER_MS = 3000;

let slowRequests = 0;
const listeners = new Set<(slow: boolean) => void>();

const changeSlowCount = (delta: number) => {
  const wasSlow = slowRequests > 0;
  slowRequests += delta;
  const isSlow = slowRequests > 0;
  if (wasSlow !== isSlow) listeners.forEach((listener) => listener(isSlow));
};

/** Wraps one API request. Any request still running after 3 s marks the server as slow. */
export const trackRequest = async <T,>(request: Promise<T>): Promise<T> => {
  let markedSlow = false;
  const timer = setTimeout(() => {
    markedSlow = true;
    changeSlowCount(1);
  }, SLOW_AFTER_MS);
  try {
    return await request;
  } finally {
    clearTimeout(timer);
    if (markedSlow) changeSlowCount(-1);
  }
};

/** True while at least one API request has been running for more than 3 s. */
export const useServerSlow = (): boolean => {
  const [slow, setSlow] = useState(() => slowRequests > 0);
  useEffect(() => {
    listeners.add(setSlow);
    setSlow(slowRequests > 0);
    return () => {
      listeners.delete(setSlow);
    };
  }, []);
  return slow;
};

/** An error from the backend, with its HTTP status (undefined when the request never got an answer). */
export class ApiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** True only when the server said the sign-in is no longer valid. Network errors and 5xx are not. */
// Checks the status field rather than instanceof, which transpiled Error
// subclasses do not always support.
export const isAuthRejected = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 401;
