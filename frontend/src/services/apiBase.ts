// Works out where the backend API lives. Shared by api.ts and authService.ts
// so every request goes to the same place.
export const getApiBaseUrl = (): string => {
  // An explicit build-time setting always wins.
  if (process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL;
  }

  const hostname = window.location.hostname;
  const protocol = window.location.protocol;

  // Production build served by the backend itself: the API is on the same
  // origin (keep the port, in case the app runs on a non-standard one).
  if (process.env.NODE_ENV === 'production') {
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${protocol}//${window.location.host}/api/v1`;
    }
  }

  // Development on the local network (e.g. testing on a phone): the backend
  // runs on port 8000 of the same machine.
  if (hostname.match(/^192\.168\.\d+\.\d+$/)) {
    return `http://${hostname}:8000/api/v1`;
  }

  return 'http://localhost:8000/api/v1';
};

export const API_BASE_URL = getApiBaseUrl();
