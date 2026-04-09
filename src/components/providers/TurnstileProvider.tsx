'use client';

import React, { createContext, useContext, useRef, useCallback, useState, useEffect } from 'react';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { registerTurnstileGetter } from '@/lib/supabase/api';

interface TurnstileContextValue {
  getToken: () => Promise<string | null>;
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
  // Queue of promises waiting for the first token
  const waitersRef = useRef<((token: string | null) => void)[]>([]);

  const handleSuccess = useCallback((t: string) => {
    setToken(t);
    setReady(true);
    // Resolve ALL pending waiters with this token
    const waiters = waitersRef.current;
    waitersRef.current = [];
    waiters.forEach((resolve) => resolve(t));
  }, []);

  const handleExpire = useCallback(() => {
    setToken(null);
    // Auto-refresh — Turnstile will call onSuccess again with a new token
    widgetRef.current?.reset();
  }, []);

  const handleError = useCallback(() => {
    setToken(null);
    // Resolve all waiters with null
    const waiters = waitersRef.current;
    waitersRef.current = [];
    waiters.forEach((resolve) => resolve(null));
  }, []);

  const getToken = useCallback(async (): Promise<string | null> => {
    // If we already have a token, return it immediately (reuse, don't consume)
    if (token) {
      return token;
    }

    // Token not ready yet — wait for Turnstile to produce one
    return new Promise<string | null>((resolve) => {
      waitersRef.current.push(resolve);
      // Timeout after 8 seconds
      setTimeout(() => {
        const idx = waitersRef.current.indexOf(resolve);
        if (idx !== -1) {
          waitersRef.current.splice(idx, 1);
          resolve(null);
        }
      }, 8000);
    });
  }, [token]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Register getToken with the API layer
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
