import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { authAPI, TokenManager, User } from '../services/authService';
import { isAuthRejected } from '../lib/serverStatus';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setWeeklyBudget: (weeklyBudget: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Check if user is authenticated on app start
  useEffect(() => {
    console.log('🔄 AuthProvider: useEffect started');
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    // Asks the server for the signed-in user until it answers, waiting longer
    // between tries. Rejects only when the server refuses the sign-in (401).
    const pause = (ms: number) =>
      new Promise((resolve) => {
        retryTimer = setTimeout(resolve, ms);
      });

    const waitForCurrentUser = async (): Promise<User> => {
      const delaysMs = [2000, 5000, 10000, 30000];
      for (let attempt = 0; ; attempt += 1) {
        await pause(delaysMs[Math.min(attempt, delaysMs.length - 1)]);
        if (cancelled) return new Promise<User>(() => {}); // unmounted: stop quietly
        try {
          const currentUser = await authAPI.getCurrentUser();
          TokenManager.setUser(currentUser);
          return currentUser;
        } catch (error) {
          if (isAuthRejected(error)) throw error;
        }
      }
    };

    // The app is already showing the saved user; swap in the server's copy
    // when it answers, or sign out if the server refuses the sign-in.
    const revalidateInBackground = () => {
      waitForCurrentUser()
        .then((currentUser) => {
          if (!cancelled) setUser(currentUser);
        })
        .catch((error) => {
          if (!cancelled && isAuthRejected(error)) {
            TokenManager.removeToken();
            setUser(null);
          }
        });
    };

    const initializeAuth = async () => {
      // Minimum loading time to prevent flash
      const startTime = Date.now();
      const minLoadingTime = 100; // Reduced to 100ms minimum loading
      
      try {
        if (authAPI.isAuthenticated()) {
          console.log('🔑 AuthProvider: Token found, validating...');
          // Verify the token with the server first, so a revoked sign-in
          // never flashes the app; the saved user is only a fallback.
          try {
            const currentUser = await authAPI.getCurrentUser();
            console.log('✅ AuthProvider: User validated:', currentUser.email);
            TokenManager.setUser(currentUser);
            setUser(currentUser);
          } catch (error) {
            if (isAuthRejected(error)) {
              // The server says the sign-in is no longer valid.
              console.warn('❌ AuthProvider: Token rejected:', error);
              TokenManager.removeToken();
              setUser(null);
            } else {
              // No answer, or the server is starting up (no signal, a sleeping
              // free host, a deploy). Keep the user signed in with the saved
              // copy and check again in the background.
              console.warn('⏳ AuthProvider: Could not reach server, using saved user:', error);
              const savedUser = TokenManager.getUser();
              if (savedUser) {
                setUser(savedUser);
                revalidateInBackground();
              } else {
                // Nothing saved to show: keep loading until the server answers.
                const currentUser = await waitForCurrentUser();
                setUser(currentUser);
              }
            }
          }
        } else {
          console.log('🚫 AuthProvider: No token found');
          // No token, user is not authenticated
          setUser(null);
        }
      } catch (error) {
        console.error('💥 AuthProvider: Auth initialization error:', error);
        // Clear the token only if the server refused it; otherwise keep it so
        // the next launch can try again.
        if (isAuthRejected(error)) TokenManager.removeToken();
        setUser(null);
      } finally {
        if (!cancelled) {
          // Ensure minimum loading time to prevent flash
          const elapsedTime = Date.now() - startTime;
          const remainingTime = Math.max(0, minLoadingTime - elapsedTime);

          console.log(`⏱️ AuthProvider: Setting loading to false in ${remainingTime}ms`);
          setTimeout(() => {
            console.log('🏁 AuthProvider: Loading complete');
            setIsLoading(false);
          }, remainingTime);
        }
      }
    };

    initializeAuth();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<void> => {
    const response = await authAPI.login({ email, password });
    setUser(response.user);
  }, []);

  const register = useCallback(async (email: string, password: string, fullName?: string): Promise<void> => {
    const response = await authAPI.register({ 
      email, 
      password, 
      full_name: fullName 
    });
    setUser(response.user);
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    await authAPI.logout();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async (): Promise<void> => {
    try {
      const currentUser = await authAPI.getCurrentUser();
      TokenManager.setUser(currentUser);
      setUser(currentUser);
    } catch (error) {
      console.error('Failed to refresh user:', error);
      // Sign out only when the server rejects the sign-in, not when it can't be reached.
      if (isAuthRejected(error)) {
        TokenManager.removeToken();
        setUser(null);
      }
    }
  }, []);

  const setWeeklyBudget = useCallback(async (weeklyBudget: number): Promise<void> => {
    const updatedUser = await authAPI.setWeeklyBudget(weeklyBudget);
    setUser(updatedUser);
  }, []);

  const isAuthenticated = useMemo(() => !!user, [user]);

  const value: AuthContextType = useMemo(() => ({
    user,
    isAuthenticated,
    isLoading,
    login,
    register,
    logout,
    refreshUser,
    setWeeklyBudget,
  }), [user, isAuthenticated, isLoading, login, register, logout, refreshUser, setWeeklyBudget]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use auth context
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Higher-order component for protected routes
interface ProtectedRouteProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ 
  children, 
  fallback = <div>Please log in to access this page.</div> 
}) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-p5-black flex items-center justify-center">
        <div className="text-p5-white text-xl font-bold">Loading...</div>
      </div>
    );
  }

  return isAuthenticated ? <>{children}</> : <>{fallback}</>;
}; 