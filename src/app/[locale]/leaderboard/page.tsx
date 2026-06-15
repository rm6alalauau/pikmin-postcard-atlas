import type { Metadata } from 'next';
import type { Locale } from '@/lib/i18n';
import { SUPPORTED_LOCALES, getPageTitle, getPageDescription, getAlternates } from '@/lib/i18n/metadata';
import LeaderboardPageContent from '@/components/pages/LeaderboardPageContent';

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
    title: getPageTitle(loc, 'leaderboard'),
    description: getPageDescription(loc),
    alternates: getAlternates('/leaderboard', loc),
  };
}

export default function LocaleLeaderboardPage() {
  return <LeaderboardPageContent />;
}
