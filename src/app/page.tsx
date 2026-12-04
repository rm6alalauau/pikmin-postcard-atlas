'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { detectBrowserLocale } from '@/lib/i18n';
import { withBasePath } from '@/lib/siteConfig';

const STORAGE_KEY = 'pikmin-locale';
const VALID_LOCALES = ['zh-TW', 'ja', 'en', 'ko'] as const;

export default function RootRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    const locale = VALID_LOCALES.includes(saved as (typeof VALID_LOCALES)[number])
      ? saved!
      : detectBrowserLocale();
    router.replace(`/${locale}/radar/`);
  }, [router]);

  const fallbackHref = withBasePath('/zh-TW/radar/');

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      <noscript>
        <meta httpEquiv="refresh" content={`0;url=${fallbackHref}`} />
      </noscript>
      <p style={{ marginBottom: '12px', opacity: 0.75 }}>Redirecting to Pikmin Postcard Atlas...</p>
      <a href={fallbackHref} style={{ color: '#4A7C59', fontWeight: 600 }}>
        Pikmin Postcard Atlas
      </a>
    </main>
  );
}
