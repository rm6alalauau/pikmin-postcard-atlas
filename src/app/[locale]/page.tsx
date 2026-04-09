import { redirect } from 'next/navigation';
import { SUPPORTED_LOCALES } from '@/lib/i18n/metadata';

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleHome({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/radar`);
}
