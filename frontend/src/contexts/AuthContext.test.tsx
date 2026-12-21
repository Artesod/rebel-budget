import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { authAPI, TokenManager, User } from '../services/authService';
import { ApiError } from '../lib/serverStatus';

jest.mock('../services/authService', () => {
  const actual = jest.requireActual('../services/authService');
  return {
    ...actual,
    authAPI: {
      ...actual.authAPI,
      isAuthenticated: jest.fn(),
      getCurrentUser: jest.fn(),
      logout: jest.fn(),
    },
  };
});

const mockedAuthAPI = authAPI as jest.Mocked<typeof authAPI>;

const savedUser = { id: 1, email: 'saved@example.com' } as User;
const freshUser = { id: 1, email: 'fresh@example.com' } as User;

const Status = () => {
  const { isLoading, user } = useAuth();
  if (isLoading) return <p>loading</p>;
  return <p>{user ? `signed in as ${user.email}` : 'signed out'}</p>;
};

const renderAuth = () =>
  render(
    <AuthProvider>
      <Status />
    </AuthProvider>
  );

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  localStorage.setItem('finance_app_token', 'token');
  mockedAuthAPI.isAuthenticated.mockReturnValue(true);
  mockedAuthAPI.getCurrentUser.mockReset();
  mockedAuthAPI.logout.mockReset();
});

afterEach(() => jest.useRealTimers());

// Lets pending promises resolve, then runs the 100 ms minimum loading timer.
const settle = async (ms = 200) => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
      jest.advanceTimersByTime(ms / 5);
    });
  }
};

test('a valid token signs in with the server copy of the user', async () => {
  mockedAuthAPI.getCurrentUser.mockResolvedValue(freshUser);
  renderAuth();
  await settle();

  expect(screen.getByText('signed in as fresh@example.com')).toBeInTheDocument();
  expect(TokenManager.getUser()).toEqual(freshUser);
});

test('a token the server rejects signs the user out', async () => {
  TokenManager.setUser(savedUser);
  mockedAuthAPI.getCurrentUser.mockRejectedValue(new ApiError('Unauthorized', 401));
  renderAuth();
  await settle();

  expect(screen.getByText('signed out')).toBeInTheDocument();
  expect(TokenManager.getToken()).toBeNull();
});

test('an unreachable server keeps the saved user signed in, then refreshes it', async () => {
  TokenManager.setUser(savedUser);
  mockedAuthAPI.getCurrentUser
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(freshUser);
  renderAuth();
  await settle();

  expect(screen.getByText('signed in as saved@example.com')).toBeInTheDocument();
  expect(TokenManager.getToken()).toBe('token');
  expect(mockedAuthAPI.logout).not.toHaveBeenCalled();

  // First background retry after 2 s.
  await settle(2000);
  expect(screen.getByText('signed in as fresh@example.com')).toBeInTheDocument();
});

test('a server error while starting up is not treated as a sign-out', async () => {
  TokenManager.setUser(savedUser);
  mockedAuthAPI.getCurrentUser.mockRejectedValue(new ApiError('Bad Gateway', 502));
  renderAuth();
  await settle();

  expect(screen.getByText('signed in as saved@example.com')).toBeInTheDocument();
  expect(TokenManager.getToken()).toBe('token');
});
