import { act, renderHook } from '@testing-library/react';
import { ApiError, isAuthRejected, trackRequest, useServerSlow } from './serverStatus';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

test('a request that answers quickly never counts as slow', async () => {
  const { result } = renderHook(() => useServerSlow());
  const request = deferred();
  const tracked = trackRequest(request.promise);

  act(() => jest.advanceTimersByTime(2000));
  await act(async () => {
    request.resolve();
    await tracked;
  });
  act(() => jest.advanceTimersByTime(5000));

  expect(result.current).toBe(false);
});

test('a request running past 3 seconds counts as slow until it finishes', async () => {
  const { result } = renderHook(() => useServerSlow());
  const request = deferred();
  const tracked = trackRequest(request.promise);

  act(() => jest.advanceTimersByTime(3000));
  expect(result.current).toBe(true);

  await act(async () => {
    request.resolve();
    await tracked;
  });
  expect(result.current).toBe(false);
});

test('a failed slow request also clears the slow state', async () => {
  const { result } = renderHook(() => useServerSlow());
  let reject!: (error: Error) => void;
  const tracked = trackRequest(new Promise((_, r) => (reject = r)));

  act(() => jest.advanceTimersByTime(3000));
  expect(result.current).toBe(true);

  await act(async () => {
    reject(new TypeError('Failed to fetch'));
    await tracked.catch(() => undefined);
  });
  expect(result.current).toBe(false);
});

test('only a 401 counts as the server rejecting the sign-in', () => {
  expect(isAuthRejected(new ApiError('Unauthorized', 401))).toBe(true);
  expect(isAuthRejected(new ApiError('Bad Gateway', 502))).toBe(false);
  expect(isAuthRejected(new TypeError('Failed to fetch'))).toBe(false);
  expect(isAuthRejected(undefined)).toBe(false);
});
