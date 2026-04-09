// =============================================
// 全球區域與子區域定義
// =============================================

import { haversineMeters } from '@/lib/supabase/api';

export interface SubRegion {
  name: string;     // 原文名稱
  nameKey: string;  // i18n key (預留)
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface Region {
  code: string;
  nameKey: string;
  flag: string;
  center: [number, number]; // [lat, lng]
  subRegions: SubRegion[];
}

// ===================== 台灣 =====================
const TAIWAN_SUB_REGIONS: SubRegion[] = [
  { name: '基隆市', nameKey: 'subregion.tw.keelung', minLat: 25.085, maxLat: 25.190, minLng: 121.690, maxLng: 121.810 },
  { name: '台北市', nameKey: 'subregion.tw.taipei', minLat: 24.960, maxLat: 25.110, minLng: 121.450, maxLng: 121.620 },
  { name: '新北市', nameKey: 'subregion.tw.newtaipei', minLat: 24.770, maxLat: 25.300, minLng: 121.280, maxLng: 122.010 },
  { name: '桃園市', nameKey: 'subregion.tw.taoyuan', minLat: 24.730, maxLat: 25.050, minLng: 121.090, maxLng: 121.410 },
  { name: '新竹市', nameKey: 'subregion.tw.hsinchu_city', minLat: 24.740, maxLat: 24.830, minLng: 120.900, maxLng: 120.990 },
  { name: '新竹縣', nameKey: 'subregion.tw.hsinchu_county', minLat: 24.550, maxLat: 24.850, minLng: 120.850, maxLng: 121.350 },
  { name: '苗栗縣', nameKey: 'subregion.tw.miaoli', minLat: 24.300, maxLat: 24.670, minLng: 120.620, maxLng: 121.160 },
  { name: '台中市', nameKey: 'subregion.tw.taichung', minLat: 24.030, maxLat: 24.450, minLng: 120.470, maxLng: 121.270 },
  { name: '彰化縣', nameKey: 'subregion.tw.changhua', minLat: 23.820, maxLat: 24.130, minLng: 120.250, maxLng: 120.680 },
  { name: '南投縣', nameKey: 'subregion.tw.nantou', minLat: 23.480, maxLat: 24.110, minLng: 120.550, maxLng: 121.240 },
  { name: '雲林縣', nameKey: 'subregion.tw.yunlin', minLat: 23.490, maxLat: 23.820, minLng: 120.150, maxLng: 120.690 },
  { name: '嘉義市', nameKey: 'subregion.tw.chiayi_city', minLat: 23.440, maxLat: 23.500, minLng: 120.400, maxLng: 120.470 },
  { name: '嘉義縣', nameKey: 'subregion.tw.chiayi_county', minLat: 23.250, maxLat: 23.600, minLng: 120.200, maxLng: 120.800 },
  { name: '台南市', nameKey: 'subregion.tw.tainan', minLat: 22.880, maxLat: 23.400, minLng: 120.100, maxLng: 120.620 },
  { name: '高雄市', nameKey: 'subregion.tw.kaohsiung', minLat: 22.470, maxLat: 23.200, minLng: 120.200, maxLng: 120.860 },
  { name: '屏東縣', nameKey: 'subregion.tw.pingtung', minLat: 21.870, maxLat: 22.680, minLng: 120.360, maxLng: 120.900 },
  { name: '宜蘭縣', nameKey: 'subregion.tw.yilan', minLat: 24.290, maxLat: 24.840, minLng: 121.450, maxLng: 121.850 },
  { name: '花蓮縣', nameKey: 'subregion.tw.hualien', minLat: 23.300, maxLat: 24.360, minLng: 121.210, maxLng: 121.660 },
  { name: '台東縣', nameKey: 'subregion.tw.taitung', minLat: 22.300, maxLat: 23.470, minLng: 120.700, maxLng: 121.550 },
  { name: '澎湖縣', nameKey: 'subregion.tw.penghu', minLat: 23.200, maxLat: 23.780, minLng: 119.300, maxLng: 119.730 },
  { name: '金門縣', nameKey: 'subregion.tw.kinmen', minLat: 24.380, maxLat: 24.530, minLng: 118.200, maxLng: 118.500 },
  { name: '連江縣', nameKey: 'subregion.tw.lienchiang', minLat: 25.930, maxLat: 26.230, minLng: 119.880, maxLng: 120.050 },
];

// ===================== 日本 =====================
const JAPAN_SUB_REGIONS: SubRegion[] = [
  // 北海道
  { name: '北海道', nameKey: 'subregion.jp.hokkaido', minLat: 41.34, maxLat: 45.55, minLng: 139.33, maxLng: 145.82 },
  // 東北地方
  { name: '青森県', nameKey: 'subregion.jp.aomori', minLat: 40.22, maxLat: 41.55, minLng: 139.49, maxLng: 141.68 },
  { name: '岩手県', nameKey: 'subregion.jp.iwate', minLat: 38.74, maxLat: 40.46, minLng: 140.65, maxLng: 142.08 },
  { name: '宮城県', nameKey: 'subregion.jp.miyagi', minLat: 37.77, maxLat: 39.00, minLng: 140.27, maxLng: 141.68 },
  { name: '秋田県', nameKey: 'subregion.jp.akita', minLat: 39.07, maxLat: 40.52, minLng: 139.69, maxLng: 140.99 },
  { name: '山形県', nameKey: 'subregion.jp.yamagata', minLat: 37.73, maxLat: 39.21, minLng: 139.52, maxLng: 140.64 },
  { name: '福島県', nameKey: 'subregion.jp.fukushima', minLat: 36.79, maxLat: 37.97, minLng: 139.16, maxLng: 141.05 },
  // 関東地方
  { name: '茨城県', nameKey: 'subregion.jp.ibaraki', minLat: 35.74, maxLat: 36.96, minLng: 139.69, maxLng: 140.85 },
  { name: '栃木県', nameKey: 'subregion.jp.tochigi', minLat: 36.20, maxLat: 37.15, minLng: 139.33, maxLng: 140.29 },
  { name: '群馬県', nameKey: 'subregion.jp.gunma', minLat: 35.99, maxLat: 37.07, minLng: 138.64, maxLng: 139.68 },
  { name: '埼玉県', nameKey: 'subregion.jp.saitama', minLat: 35.75, maxLat: 36.29, minLng: 138.91, maxLng: 139.91 },
  { name: '千葉県', nameKey: 'subregion.jp.chiba', minLat: 34.90, maxLat: 36.11, minLng: 139.75, maxLng: 140.87 },
  { name: '東京都', nameKey: 'subregion.jp.tokyo', minLat: 35.51, maxLat: 35.90, minLng: 138.94, maxLng: 139.92 },
  { name: '神奈川県', nameKey: 'subregion.jp.kanagawa', minLat: 35.13, maxLat: 35.67, minLng: 138.91, maxLng: 139.78 },
  // 中部地方
  { name: '新潟県', nameKey: 'subregion.jp.niigata', minLat: 36.73, maxLat: 38.56, minLng: 137.64, maxLng: 140.04 },
  { name: '富山県', nameKey: 'subregion.jp.toyama', minLat: 36.27, maxLat: 36.99, minLng: 136.77, maxLng: 137.77 },
  { name: '石川県', nameKey: 'subregion.jp.ishikawa', minLat: 36.07, maxLat: 37.85, minLng: 136.23, maxLng: 137.40 },
  { name: '福井県', nameKey: 'subregion.jp.fukui', minLat: 35.37, maxLat: 36.29, minLng: 135.45, maxLng: 136.85 },
  { name: '山梨県', nameKey: 'subregion.jp.yamanashi', minLat: 35.18, maxLat: 35.90, minLng: 138.18, maxLng: 139.15 },
  { name: '長野県', nameKey: 'subregion.jp.nagano', minLat: 35.21, maxLat: 37.03, minLng: 137.31, maxLng: 138.73 },
  { name: '岐阜県', nameKey: 'subregion.jp.gifu', minLat: 35.14, maxLat: 36.47, minLng: 136.26, maxLng: 137.65 },
  { name: '静岡県', nameKey: 'subregion.jp.shizuoka', minLat: 34.58, maxLat: 35.64, minLng: 137.49, maxLng: 139.17 },
  { name: '愛知県', nameKey: 'subregion.jp.aichi', minLat: 34.57, maxLat: 35.43, minLng: 136.67, maxLng: 137.84 },
  // 近畿地方
  { name: '三重県', nameKey: 'subregion.jp.mie', minLat: 33.72, maxLat: 35.18, minLng: 135.85, maxLng: 136.99 },
  { name: '滋賀県', nameKey: 'subregion.jp.shiga', minLat: 34.77, maxLat: 35.56, minLng: 135.76, maxLng: 136.45 },
  { name: '京都府', nameKey: 'subregion.jp.kyoto', minLat: 34.76, maxLat: 35.78, minLng: 134.85, maxLng: 136.06 },
  { name: '大阪府', nameKey: 'subregion.jp.osaka', minLat: 34.27, maxLat: 34.98, minLng: 135.09, maxLng: 135.78 },
  { name: '兵庫県', nameKey: 'subregion.jp.hyogo', minLat: 34.16, maxLat: 35.67, minLng: 134.26, maxLng: 135.47 },
  { name: '奈良県', nameKey: 'subregion.jp.nara', minLat: 34.00, maxLat: 34.86, minLng: 135.56, maxLng: 136.23 },
  { name: '和歌山県', nameKey: 'subregion.jp.wakayama', minLat: 33.43, maxLat: 34.38, minLng: 135.07, maxLng: 136.01 },
  // 中国地方
  { name: '鳥取県', nameKey: 'subregion.jp.tottori', minLat: 35.07, maxLat: 35.62, minLng: 133.16, maxLng: 134.52 },
  { name: '島根県', nameKey: 'subregion.jp.shimane', minLat: 34.31, maxLat: 35.62, minLng: 131.66, maxLng: 133.38 },
  { name: '岡山県', nameKey: 'subregion.jp.okayama', minLat: 34.37, maxLat: 35.35, minLng: 133.26, maxLng: 134.41 },
  { name: '広島県', nameKey: 'subregion.jp.hiroshima', minLat: 34.04, maxLat: 35.12, minLng: 132.03, maxLng: 133.43 },
  { name: '山口県', nameKey: 'subregion.jp.yamaguchi', minLat: 33.73, maxLat: 34.77, minLng: 130.79, maxLng: 132.22 },
  // 四国地方
  { name: '徳島県', nameKey: 'subregion.jp.tokushima', minLat: 33.48, maxLat: 34.25, minLng: 133.63, maxLng: 134.80 },
  { name: '香川県', nameKey: 'subregion.jp.kagawa', minLat: 34.07, maxLat: 34.50, minLng: 133.49, maxLng: 134.45 },
  { name: '愛媛県', nameKey: 'subregion.jp.ehime', minLat: 32.90, maxLat: 34.14, minLng: 132.01, maxLng: 133.69 },
  { name: '高知県', nameKey: 'subregion.jp.kochi', minLat: 32.70, maxLat: 33.88, minLng: 132.47, maxLng: 134.31 },
  // 九州・沖縄地方
  { name: '福岡県', nameKey: 'subregion.jp.fukuoka', minLat: 33.00, maxLat: 33.97, minLng: 130.02, maxLng: 131.19 },
  { name: '佐賀県', nameKey: 'subregion.jp.saga', minLat: 32.94, maxLat: 33.61, minLng: 129.74, maxLng: 130.55 },
  { name: '長崎県', nameKey: 'subregion.jp.nagasaki', minLat: 32.56, maxLat: 34.73, minLng: 128.60, maxLng: 130.47 },
  { name: '熊本県', nameKey: 'subregion.jp.kumamoto', minLat: 32.08, maxLat: 33.19, minLng: 130.10, maxLng: 131.33 },
  { name: '大分県', nameKey: 'subregion.jp.oita', minLat: 32.72, maxLat: 33.74, minLng: 130.81, maxLng: 132.12 },
  { name: '宮崎県', nameKey: 'subregion.jp.miyazaki', minLat: 31.35, maxLat: 32.85, minLng: 130.69, maxLng: 131.88 },
  { name: '鹿児島県', nameKey: 'subregion.jp.kagoshima', minLat: 27.00, maxLat: 32.33, minLng: 128.34, maxLng: 131.80 },
  { name: '沖縄県', nameKey: 'subregion.jp.okinawa', minLat: 24.04, maxLat: 27.89, minLng: 122.93, maxLng: 131.33 },
];

// ===================== 所有區域 =====================
export const ALL_REGIONS: Region[] = [
  {
    code: 'TW',
    nameKey: 'region.TW',
    flag: '🇹🇼',
    center: [23.5, 121.0],
    subRegions: TAIWAN_SUB_REGIONS,
  },
  {
    code: 'JP',
    nameKey: 'region.JP',
    flag: '🇯🇵',
    center: [36.2, 138.3],
    subRegions: JAPAN_SUB_REGIONS,
  },
  {
    code: 'HK',
    nameKey: 'region.HK',
    flag: '🇭🇰',
    center: [22.3, 114.17],
    subRegions: [], // 預留
  },
  {
    code: 'KR',
    nameKey: 'region.KR',
    flag: '🇰🇷',
    center: [37.55, 126.99],
    subRegions: [], // 預留
  },
];

export function getSubRegionFromCoords(regionCode: string, lat: number, lng: number): string {
  const region = ALL_REGIONS.find(r => r.code === regionCode);
  if (!region || region.subRegions.length === 0) return '其他';

  // 1. 優先嘗試檢查是否落在精確的 Bounding Box 內（面積小的優先）
  const prioritized = [...region.subRegions].sort((a, b) => {
    const areaA = (a.maxLat - a.minLat) * (a.maxLng - a.minLng);
    const areaB = (b.maxLat - b.minLat) * (b.maxLng - b.minLng);
    return areaA - areaB;
  });

  for (const sr of prioritized) {
    if (lat >= sr.minLat && lat <= sr.maxLat && lng >= sr.minLng && lng <= sr.maxLng) {
      return sr.name;
    }
  }

  // 2. 如果沒有落在任何精確 Bounding Box 內（通常是不規則的邊界造成的缺漏），
  // 則 fallback 強制歸類給「中心點距離最近」的縣市。
  let minDist = Infinity;
  let nearestSubRegion = '其他';

  for (const sr of region.subRegions) {
    const centerLat = (sr.minLat + sr.maxLat) / 2;
    const centerLng = (sr.minLng + sr.maxLng) / 2;
    const dist = haversineMeters(lat, lng, centerLat, centerLng);
    if (dist < minDist) {
      minDist = dist;
      nearestSubRegion = sr.name;
    }
  }

  return nearestSubRegion;
}

/**
 * 根據子區域名稱取得 bounding box
 */
export function getSubRegionBoundingBox(regionCode: string, name: string): SubRegion | undefined {
  const region = ALL_REGIONS.find(r => r.code === regionCode);
  return region?.subRegions.find(sr => sr.name === name);
}

/**
 * 取得某區域的所有子區域名稱
 */
export function getSubRegionNames(regionCode: string): string[] {
  const region = ALL_REGIONS.find(r => r.code === regionCode);
  return region?.subRegions.map(sr => sr.name) ?? [];
}

/**
 * 取得整個區域的 bounding box（合併所有子區域）
 */
export function getRegionBoundingBox(regionCode: string): { minLat: number; maxLat: number; minLng: number; maxLng: number } | undefined {
  const region = ALL_REGIONS.find(r => r.code === regionCode);
  if (!region || region.subRegions.length === 0) return undefined;

  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  for (const sr of region.subRegions) {
    if (sr.minLat < minLat) minLat = sr.minLat;
    if (sr.maxLat > maxLat) maxLat = sr.maxLat;
    if (sr.minLng < minLng) minLng = sr.minLng;
    if (sr.maxLng > maxLng) maxLng = sr.maxLng;
  }
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * 根據 GPS 座標自動偵測最近的區域
 */
export function detectNearestRegion(lat: number, lng: number): string {
  let minDist = Infinity;
  let nearest = 'TW';
  for (const region of ALL_REGIONS) {
    const dist = haversineMeters(lat, lng, region.center[0], region.center[1]);
    if (dist < minDist) {
      minDist = dist;
      nearest = region.code;
    }
  }
  return nearest;
}
