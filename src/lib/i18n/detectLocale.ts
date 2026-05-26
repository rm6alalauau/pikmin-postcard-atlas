// 共用的語系偵測邏輯（redirect 頁面使用）
import type { Locale } from '@/lib/i18n';

/**
 * 偵測使用者偏好語系：
 * 1. 優先檢查 localStorage (使用者手動選過的)
 * 2. 偵測 navigator.language
 * 3. 預設 zh-TW
 */
export function detectLocaleFromBrowser(): Locale {
  if (typeof window === 'undefined') return 'zh-TW';

  // 1. Check localStorage
  try {
    const saved = localStorage.getItem('pikmin-locale');
    if (saved && ['zh-TW', 'ja', 'en', 'ko'].includes(saved)) {
      return saved as Locale;
    }
  } catch {
    // localStorage 不可用
  }

  // 2. Detect from browser
  const lang = navigator.language || '';
  if (lang.startsWith('ja')) return 'ja';
  if (lang.startsWith('en')) return 'en';
  if (lang.startsWith('ko')) return 'ko';

  // 3. Default
  return 'zh-TW';
}
