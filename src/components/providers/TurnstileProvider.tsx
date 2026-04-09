'use client';

import React, { createContext, useContext, useRef, useCallback, useState, useEffect } from 'react';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { registerTurnstileGetter } from '@/lib/supabase/api';

interface TurnstileContextValue {
  /** Get a fresh Turnstile token. Returns the token string or null on failure. */
  getToken: () => Promise<string | null>;
  /** Whether Turnstile is ready */
  ready: boolean;
}

const TurnstileContext = createContext<TurnstileContextValue>({
  getToken: async () => null,
  ready: false,
});

export const useTurnstile = () => useContext(TurnstileContext);

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';

export default function TurnstileProvider({ children }: { children: React.ReactNode }) {
  const widgetRef = useRef<TurnstileInstance | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const resolveRef = useRef<((token: string | null) => void) | null>(null);

  const handleSuccess = useCallback((t: string) => {
    setToken(t);
    setReady(true);
    // If there's a pending getToken call, resolve it
    if (resolveRef.current) {
      resolveRef.current(t);
      resolveRef.current = null;
    }
  }, []);

  const handleExpire = useCallback(() => {
    setToken(null);
    // Auto-refresh
    widgetRef.current?.reset();
  }, []);

  const handleError = useCallback(() => {
    setToken(null);
    if (resolveRef.current) {
      resolveRef.current(null);
      resolveRef.current = null;
    }
  }, []);

  const getToken = useCallback(async (): Promise<string | null> => {
    // If we already have a valid token, return it and then refresh for next use
    if (token) {
      const currentToken = token;
      // Reset for next call (Turnstile tokens are single-use on the server)
      setToken(null);
      // Trigger a background refresh
      setTimeout(() => widgetRef.current?.reset(), 0);
      return currentToken;
    }

    // Otherwise, trigger a new verification and wait for it
    widgetRef.current?.reset();
    return new Promise<string | null>((resolve) => {
      resolveRef.current = resolve;
      // Timeout after 15s
      setTimeout(() => {
        if (resolveRef.current === resolve) {
          resolveRef.current = null;
          resolve(null);
        }
      }, 15000);
    });
  }, [token]);

  // Skip rendering on server / when no site key is available
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Register getToken with the API layer for automatic token injection
  useEffect(() => {
    registerTurnstileGetter(getToken);
  }, [getToken]);

  return (
    <TurnstileContext.Provider value={{ getToken, ready }}>
      {children}
      {mounted && SITE_KEY && (
        <Turnstile
          ref={widgetRef}
          siteKey={SITE_KEY}
          options={{
            size: 'invisible',
            retry: 'auto',
            refreshExpired: 'auto',
          }}
          onSuccess={handleSuccess}
          onExpire={handleExpire}
          onError={handleError}
        />
      )}
    </TurnstileContext.Provider>
  );
}
