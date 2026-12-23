import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser } from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authPending: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authPending, setAuthPending] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      },
      (err) => {
        setAuthError(err.message);
        setAuthReady(true);
      },
    );
    return unsubscribe;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      authPending,
      authError,
      signIn: async () => {
        setAuthPending(true);
        setAuthError(null);
        try {
          await signInWithGoogle();
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Unable to sign in with Google.';
          if (!message.includes('popup-closed-by-user')) {
            setAuthError(message);
          }
        } finally {
          setAuthPending(false);
        }
      },
      signOut: async () => {
        setAuthPending(true);
        setAuthError(null);
        try {
          await signOutUser();
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Unable to sign out.');
        } finally {
          setAuthPending(false);
        }
      },
      clearAuthError: () => setAuthError(null),
    }),
    [user, authReady, authPending, authError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
