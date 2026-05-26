import type { Metadata } from 'next';
import type { Locale } from '@/lib/i18n';
import { SUPPORTED_LOCALES, getPageTitle, getPageDescription, getAlternates } from '@/lib/i18n/metadata';
import ProfilePage from '@/components/pages/ProfilePageContent';

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const loc = (SUPPORTED_LOCALES.includes(locale as Locale) ? locale : 'zh-TW') as Locale;

  return {
    title: getPageTitle(loc, 'profile'),
    description: getPageDescription(loc),
    alternates: getAlternates('/profile', loc),
  };
}

export default function LocaleProfilePage() {
  return <ProfilePage />;
}
