import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import type {
  AcademicYear,
  BranchName,
  SemesterName,
  UserProfile,
} from '../types/academic.ts';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateStudentProfile: (updates: {
    displayName: string;
    college?: string;
    branch?: BranchName | '';
    academicYear?: AcademicYear | '';
    semester?: SemesterName | '';
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapTimestampToIso(value: unknown): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const userPath = `users/${nextUser.uid}`;
      try {
        const userRef = doc(db, 'users', nextUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data();
          setProfile({
            uid: String(data.uid || nextUser.uid),
            email: String(data.email || nextUser.email || ''),
            displayName: String(
              data.displayName || nextUser.displayName || 'Student'
            ),
            college: data.college ? String(data.college) : undefined,
            branch: data.branch ? (data.branch as BranchName) : undefined,
            academicYear: data.academicYear
              ? (data.academicYear as AcademicYear)
              : undefined,
            semester: data.semester
              ? (data.semester as SemesterName)
              : undefined,
            role: 'student',
            createdAtIso: mapTimestampToIso(data.createdAt),
            updatedAtIso: mapTimestampToIso(data.updatedAt),
          });
        } else if (nextUser.emailVerified && nextUser.email) {
          const cleanName = (nextUser.displayName || 'Student').slice(0, 120);
          const cleanEmail = nextUser.email.slice(0, 256);
          await setDoc(userRef, {
            uid: nextUser.uid,
            email: cleanEmail,
            displayName: cleanName,
            role: 'student',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile({
            uid: nextUser.uid,
            email: cleanEmail,
            displayName: cleanName,
            role: 'student',
            createdAtIso: new Date().toISOString(),
            updatedAtIso: new Date().toISOString(),
          });
        }
      } catch (error) {
        console.error('Error syncing user profile:', error);
        if (
          error instanceof Error &&
          error.message.includes('Missing or insufficient permissions')
        ) {
          try {
            handleFirestoreError(error, OperationType.GET, userPath);
          } catch (formatted) {
            setAuthError(
              formatted instanceof Error
                ? 'Unable to load student profile permissions.'
                : 'Profile error.'
            );
          }
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Google sign-in could not be completed.';
      if (message.includes('popup-closed-by-user')) {
        setAuthError('Sign-in popup was closed before completing.');
      } else {
        setAuthError(message);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const updateStudentProfile = async (updates: {
    displayName: string;
    college?: string;
    branch?: BranchName | '';
    academicYear?: AcademicYear | '';
    semester?: SemesterName | '';
  }) => {
    if (!user) {
      throw new Error('Sign in required to update profile.');
    }
    const userPath = `users/${user.uid}`;
    const trimmedName = updates.displayName.trim().slice(0, 120);
    if (!trimmedName) {
      throw new Error('Display name cannot be empty.');
    }

    const payload: Record<string, unknown> = {
      displayName: trimmedName,
      updatedAt: serverTimestamp(),
    };
    if (updates.college !== undefined) {
      payload.college = updates.college.slice(0, 160);
    }
    if (updates.branch !== undefined) {
      payload.branch = updates.branch.slice(0, 80);
    }
    if (updates.academicYear !== undefined) {
      payload.academicYear = updates.academicYear.slice(0, 40);
    }
    if (updates.semester !== undefined) {
      payload.semester = updates.semester.slice(0, 40);
    }

    try {
      await updateDoc(doc(db, 'users', user.uid), payload);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: trimmedName,
              college: updates.college ?? prev.college,
              branch: updates.branch ?? prev.branch,
              academicYear: updates.academicYear ?? prev.academicYear,
              semester: updates.semester ?? prev.semester,
              updatedAtIso: new Date().toISOString(),
            }
          : prev
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isSigningIn,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signOutUser,
        updateStudentProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
