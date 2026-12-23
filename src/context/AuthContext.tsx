import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, completeGoogleRedirectSignIn, signInWithGoogle, signOutUser } from '../lib/firebase';

function formatAuthError(err: unknown): string | null {
  const raw = err instanceof Error ? err.message : 'Unable to sign in with Google.';
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || raw.includes('popup-closed-by-user')) {
    return null;
  }
  if (code === 'auth/popup-blocked' || raw.includes('popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Allow popups for this site or open it in a new tab and try again.';
  }
  if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
    return 'This domain is not authorized for Google Sign-In yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.';
  }
  return raw;
}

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
    void completeGoogleRedirectSignIn().catch((err) => {
      const formatted = formatAuthError(err);
      if (formatted) setAuthError(formatted);
    });

    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      },
      (err) => {
        const formatted = formatAuthError(err);
        if (formatted) setAuthError(formatted);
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
          const formatted = formatAuthError(err);
          if (formatted) setAuthError(formatted);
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
