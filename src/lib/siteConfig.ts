export const SITE_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

export const GITHUB_REPO_URL = 'https://github.com/rm6alalauau/pikmin-postcard-atlas';

export const DOMAIN_EXPIRY_DATE = '2027-03-30';

export const OPEN_SUNSET_LETTER_EVENT = 'pikmin-open-sunset-letter';

export function withBasePath(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return SITE_BASE_PATH ? `${SITE_BASE_PATH}${normalized}` : normalized;
}

export function openSunsetLetter(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_SUNSET_LETTER_EVENT));
  }
}
