'use client';

import React, { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const STATIC_AUTH_CONTEXT: AuthContextType = {
  session: null,
  user: null,
  loading: false,
  signInWithGoogle: async () => {},
  signOut: async () => {},
};

const AuthContext = createContext<AuthContextType>(STATIC_AUTH_CONTEXT);

export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <AuthContext.Provider value={STATIC_AUTH_CONTEXT}>
      {children}
    </AuthContext.Provider>
  );
}
