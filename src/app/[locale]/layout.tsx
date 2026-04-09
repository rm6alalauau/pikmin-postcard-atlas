import type { Metadata } from 'next';
import type { Locale } from '@/lib/i18n';
import { SUPPORTED_LOCALES, getSiteMeta, getAlternates } from '@/lib/i18n/metadata';

// 靜態匯出時產生所有支援語系的頁面
export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

// 根據 URL 語系動態產生 SEO metadata
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: localeParam } = await params;
  const locale = (SUPPORTED_LOCALES.includes(localeParam as Locale) ? localeParam : 'zh-TW') as Locale;
  const meta = getSiteMeta(locale);

  return {
    title: {
      default: meta.title,
      template: `%s | ${meta.title}`,
    },
    description: meta.description,
    alternates: getAlternates(''),
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: `https://pikmin-atlas.com/${locale}`,
      siteName: 'Pikmin Postcard Atlas',
      type: 'website',
    },
  };
}

import AuthProvider from "@/components/providers/AuthProvider";
import LocaleProvider from "@/components/providers/LocaleProvider";
import RegionProvider from "@/components/providers/RegionProvider";
import AppShell from "@/components/layout/AppShell";
import TurnstileProvider from "@/components/providers/TurnstileProvider";

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: localeParam } = await params;
  const locale = (SUPPORTED_LOCALES.includes(localeParam as Locale) ? localeParam : 'zh-TW') as Locale;

  return (
    <LocaleProvider initialLocale={locale}>
      <RegionProvider>
        <AuthProvider>
          <TurnstileProvider>
            <AppShell>{children}</AppShell>
          </TurnstileProvider>
        </AuthProvider>
      </RegionProvider>
    </LocaleProvider>
  );
}
