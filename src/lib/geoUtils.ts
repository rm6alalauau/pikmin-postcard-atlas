// =============================================
// 台灣縣市座標邊界框
// 根據經緯度判斷明信片所在縣市
// =============================================

interface BoundingBox {
  name: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

// 台灣各縣市的大致邊界框 (由北到南排列)
// 注意：邊界框是近似值，部分邊界區域可能有重疊
const TAIWAN_CITIES: BoundingBox[] = [
  { name: '基隆市', minLat: 25.085, maxLat: 25.190, minLng: 121.690, maxLng: 121.810 },
  { name: '台北市', minLat: 24.960, maxLat: 25.110, minLng: 121.450, maxLng: 121.620 },
  { name: '新北市', minLat: 24.770, maxLat: 25.300, minLng: 121.280, maxLng: 122.010 },
  { name: '桃園市', minLat: 24.730, maxLat: 25.050, minLng: 121.090, maxLng: 121.410 },
  { name: '新竹市', minLat: 24.740, maxLat: 24.830, minLng: 120.900, maxLng: 120.990 },
  { name: '新竹縣', minLat: 24.550, maxLat: 24.850, minLng: 120.850, maxLng: 121.350 },
  { name: '苗栗縣', minLat: 24.300, maxLat: 24.670, minLng: 120.620, maxLng: 121.160 },
  { name: '台中市', minLat: 24.030, maxLat: 24.450, minLng: 120.470, maxLng: 121.270 },
  { name: '彰化縣', minLat: 23.820, maxLat: 24.130, minLng: 120.250, maxLng: 120.680 },
  { name: '南投縣', minLat: 23.480, maxLat: 24.110, minLng: 120.550, maxLng: 121.240 },
  { name: '雲林縣', minLat: 23.490, maxLat: 23.820, minLng: 120.150, maxLng: 120.690 },
  { name: '嘉義市', minLat: 23.440, maxLat: 23.500, minLng: 120.400, maxLng: 120.470 },
  { name: '嘉義縣', minLat: 23.250, maxLat: 23.600, minLng: 120.200, maxLng: 120.800 },
  { name: '台南市', minLat: 22.880, maxLat: 23.400, minLng: 120.100, maxLng: 120.620 },
  { name: '高雄市', minLat: 22.470, maxLat: 23.200, minLng: 120.200, maxLng: 120.860 },
  { name: '屏東縣', minLat: 21.870, maxLat: 22.680, minLng: 120.360, maxLng: 120.900 },
  { name: '宜蘭縣', minLat: 24.290, maxLat: 24.840, minLng: 121.450, maxLng: 121.850 },
  { name: '花蓮縣', minLat: 23.300, maxLat: 24.360, minLng: 121.210, maxLng: 121.660 },
  { name: '台東縣', minLat: 22.300, maxLat: 23.470, minLng: 120.700, maxLng: 121.550 },
  { name: '澎湖縣', minLat: 23.200, maxLat: 23.780, minLng: 119.300, maxLng: 119.730 },
  { name: '金門縣', minLat: 24.380, maxLat: 24.530, minLng: 118.200, maxLng: 118.500 },
  { name: '連江縣', minLat: 25.930, maxLat: 26.230, minLng: 119.880, maxLng: 120.050 },
];

/**
 * 根據經緯度判斷所在縣市（優先匹配更小的區域）
 * 台北市/基隆市/新竹市/嘉義市 比 新北市/新竹縣/嘉義縣 優先匹配
 */
export function getCityFromCoords(lat: number, lng: number): string {
  // 優先匹配「市」（面積較小，更精確），再匹配「縣」
  const prioritized = [...TAIWAN_CITIES].sort((a, b) => {
    const areaA = (a.maxLat - a.minLat) * (a.maxLng - a.minLng);
    const areaB = (b.maxLat - b.minLat) * (b.maxLng - b.minLng);
    return areaA - areaB; // 小面積優先
  });

  for (const city of prioritized) {
    if (
      lat >= city.minLat && lat <= city.maxLat &&
      lng >= city.minLng && lng <= city.maxLng
    ) {
      return city.name;
    }
  }
  return '其他';
}

/**
 * 根據縣市名稱取得其 Bounding Box
 */
export function getCityBoundingBox(cityName: string): BoundingBox | undefined {
  return TAIWAN_CITIES.find(c => c.name === cityName);
}

/**
 * 取得所有台灣縣市名稱（有排序的）
 */
export const ALL_TAIWAN_CITIES = TAIWAN_CITIES.map((c) => c.name);

/**
 * Fisher-Yates 洗牌演算法 — 每次呼叫產生不同的隨機排列
 */
export function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const earthRadius = 6_371_000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
