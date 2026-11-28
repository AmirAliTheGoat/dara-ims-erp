import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleAuthProvider, testFirestoreConnection } from '../lib/firebase';
import {
  BOOTSTRAPPED_CEO_EMAIL,
  ROLE_DEFINITIONS,
  type ModuleKey,
  type RoleInvite,
  type UserProfile,
} from '../types/erp';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  accessDeniedReason: string | null;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  retryConnection: () => void;
  canAccessModule: (mod: ModuleKey) => boolean;
  canViewFinancials: boolean;
  isCeo: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDeniedReason, setAccessDeniedReason] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAccessDeniedReason(null);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setLoading(false);
        return;
      }

      void testFirestoreConnection();

      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = { id: snap.id, ...(snap.data() as Omit<UserProfile, 'id'>) };
          if (!data.isActive) {
            setProfile(null);
            setAccessDeniedReason('حساب کاربری شما توسط مدیرعامل غیرفعال شده است.');
          } else {
            setProfile(data);
          }
          setLoading(false);
          return;
        }

        const email = (user.email || '').toLowerCase();

        // 1. Bootstrapped CEO onboarding
        if (email === BOOTSTRAPPED_CEO_EMAIL && user.emailVerified) {
          const newCeo: Omit<UserProfile, 'id'> = {
            uid: user.uid,
            email,
            fullName: user.displayName || 'مدیرعامل کارخانه دارا',
            role: 'ceo',
            department: ROLE_DEFINITIONS.ceo.departmentFa,
            isActive: true,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newCeo);
          setProfile({ id: user.uid, ...newCeo });
          setLoading(false);
          return;
        }

        // 2. Pre-provisioned CEO invite check
        if (email) {
          const inviteSnap = await getDoc(doc(db, 'role_invites', email));
          if (inviteSnap.exists()) {
            const invite = inviteSnap.data() as RoleInvite;
            if (!invite.isActive) {
              setProfile(null);
              setAccessDeniedReason('دعوت‌نامه کاربری شما در حال حاضر غیرفعال است.');
              setLoading(false);
              return;
            }
            const newProfile: Omit<UserProfile, 'id'> = {
              uid: user.uid,
              email,
              fullName: invite.fullName || user.displayName || email,
              role: invite.role,
              department: invite.department,
              isActive: invite.isActive,
              createdBy: invite.createdBy,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, newProfile);
            setProfile({ id: user.uid, ...newProfile });
            setLoading(false);
            return;
          }
        }

        // 3. Unauthorized email (not invited by CEO)
        setProfile(null);
        setAccessDeniedReason(
          `حساب کاربری (${email}) در فهرست پرسنل مجاز کارخانه فرآورده‌های گوشتی دارا ثبت نشده است. لطفاً از مدیرعامل درخواست تعریف سطح دسترسی نمایید.`
        );
      } catch (err) {
        console.error('Auth profile load error:', err);
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('offline') || msg.includes('unavailable')) {
          setAuthError('اتصال به سرور پایگاه‌داده با اختلال مواجه شد. لطفاً اتصال اینترنت خود را بررسی کرده و دکمه «تلاش مجدد» را بزنید.');
        } else {
          setAuthError('خطا در بارگذاری پروفایل کاربری و بررسی سطح دسترسی.');
        }
        setProfile(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [retryToken]);

  const retryConnection = () => {
    setLoading(true);
    setAuthError(null);
    setRetryToken((n) => n + 1);
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `دامنه فعلی (${host}) در فهرست دامنه‌های مجاز Firebase Authentication ثبت نشده است. لطفاً این دامنه را در Firebase Console ← Authentication ← Settings ← Authorized domains اضافه کنید.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError('مرورگر شما پنجره ورود گوگل (Popup) را مسدود کرده است. لطفاً نمایش پنجره بازشو را برای این سایت مجاز کرده و دوباره تلاش کنید.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('پنجره انتخاب حساب گوگل پیش از تکمیل ورود بسته شد. لطفاً مجدداً تلاش کنید.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('اختلال در ارتباط با سرورهای احراز هویت گوگل. لطفاً اتصال اینترنت (یا فیلترشکن) خود را بررسی کرده و دوباره تلاش کنید.');
      } else {
        setAuthError(`ورود با حساب گوگل ناموفق بود${code ? ` (${code})` : ''}. لطفاً مجدداً تلاش کنید.`);
      }
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setAccessDeniedReason(null);
  };

  const roleMeta = profile ? ROLE_DEFINITIONS[profile.role] : null;
  const canAccessModule = (mod: ModuleKey) => (roleMeta ? roleMeta.allowedModules.includes(mod) : false);
  const canViewFinancials = Boolean(roleMeta?.canViewFinancials);
  const isCeo = profile?.role === 'ceo';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        accessDeniedReason,
        authError,
        signInWithGoogle,
        logout,
        retryConnection,
        canAccessModule,
        canViewFinancials,
        isCeo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
