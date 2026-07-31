// =============================================
// 全球區域與子區域定義
// =============================================

import { haversineMeters } from '@/lib/geoUtils';
import usStates from '@/data/us-states.json';

export interface SubRegion {
  name: string;     // 原文名稱
  nameKey: string;  // i18n key (預留)
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  // 可選：精確的地理中心座標，用於重疊區域的距離判定（若未設定則用 bbox 中心）
  center?: [number, number]; // [lat, lng]
  // 可選的進階邊界判斷，用於處理 BBOX 嚴重重疊的地區（例如高雄和屏東）
  customBoundsCheck?: (lat: number, lng: number) => boolean;
  // 用於資料庫撈取的專用 BBOX（若為了避開空間索引造成的極端聚集效應，可提供更縮限的查詢框）
  fetchBox?: { minLat: number; maxLat: number; minLng: number; maxLng: number };
}

export interface Region {
  code: string;
  nameKey: string;
  flag: string;
  center: [number, number]; // [lat, lng]
  subRegions: SubRegion[];
  disabled?: boolean;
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
  {
    name: '高雄市', nameKey: 'subregion.tw.kaohsiung', minLat: 22.470, maxLat: 23.470, minLng: 120.170, maxLng: 120.900,
    fetchBox: { minLat: 22.560, maxLat: 22.800, minLng: 120.250, maxLng: 120.420 }, // 聚焦高雄市區，避開高屏交界導致的索引偏移 (林園聚集效應)
    customBoundsCheck: (lat, lng) => {
      // 若在屏東縣以南（小琉球、恆春等）絕對不是高雄
      if (lat < 22.45) return false;
      // 以高屏溪作為粗略劃分: 西半部多屬高雄，東側山區(茂林/桃源)緯度偏高
      // 大致上：東經120.48以東，且緯度低於22.8的，主要是屏東（除了局部的山區交界以外）
      if (lng > 120.48 && lat < 22.80) return false;
      return true;
    }
  },
  {
    name: '屏東縣', nameKey: 'subregion.tw.pingtung', minLat: 21.870, maxLat: 22.880, minLng: 120.360, maxLng: 120.900,
    fetchBox: { minLat: 22.350, maxLat: 22.750, minLng: 120.440, maxLng: 120.600 }, // 聚焦屏東市與潮州等人口密集區，避開高雄交界
    customBoundsCheck: (lat, lng) => {
      // 以高屏溪作為粗略劃分: 若在 120.43 以西，且緯度高於 22.45（如林園、大寮），多為高雄
      if (lng < 120.43 && lat > 22.45) return false;
      return true;
    }
  },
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

// ===================== 香港與澳門 =====================
const HK_SUB_REGIONS: SubRegion[] = [
  { name: '香港島', nameKey: 'subregion.hk.hki', minLat: 22.20, maxLat: 22.30, minLng: 114.11, maxLng: 114.26 },
  { name: '九龍', nameKey: 'subregion.hk.kowloon', minLat: 22.30, maxLat: 22.35, minLng: 114.12, maxLng: 114.23 },
  { name: '新界', nameKey: 'subregion.hk.nt', minLat: 22.15, maxLat: 22.56, minLng: 113.80, maxLng: 114.45 },
  { name: '澳門', nameKey: 'subregion.hk.macau', minLat: 22.10, maxLat: 22.25, minLng: 113.52, maxLng: 113.60 },
];

// ===================== 馬來西亞 =====================
const MALAYSIA_SUB_REGIONS: SubRegion[] = [
  { name: 'Kuala Lumpur', nameKey: 'subregion.my.kuala_lumpur', center: [3.139, 101.687], minLat: 3.0334, maxLat: 3.2446, minLng: 101.6151, maxLng: 101.7585 },
  { name: 'Selangor', nameKey: 'subregion.my.selangor', center: [3.200, 101.500], minLat: 2.4046, maxLat: 3.8704, minLng: 100.3875, maxLng: 101.9698 },
  { name: 'Putrajaya', nameKey: 'subregion.my.putrajaya', center: [2.930, 101.696], minLat: 2.8768, maxLat: 2.9831, minLng: 101.6598, maxLng: 101.7327 },
  { name: 'Johor', nameKey: 'subregion.my.johor', center: [1.800, 103.400], minLat: 1.1957, maxLat: 2.8346, minLng: 102.3475, maxLng: 104.7512 },
  { name: 'Penang', nameKey: 'subregion.my.penang', center: [5.354, 100.363], minLat: 5.1220, maxLat: 5.5857, minLng: 100.1750, maxLng: 100.5503 },
  { name: 'Perak', nameKey: 'subregion.my.perak', center: [4.590, 101.090], minLat: 3.6675, maxLat: 5.9344, minLng: 100.3613, maxLng: 101.7533 },
  { name: 'Melaka', nameKey: 'subregion.my.malacca', center: [2.190, 102.250], minLat: 1.8395, maxLat: 2.4990, minLng: 101.8328, maxLng: 102.5944 },
  { name: 'Negeri Sembilan', nameKey: 'subregion.my.negeri_sembilan', center: [2.730, 102.050], minLat: 2.2133, maxLat: 3.2903, minLng: 101.5801, maxLng: 102.7011 },
  {
    name: 'Pahang', nameKey: 'subregion.my.pahang',
    center: [3.810, 103.330], // 關丹 (Kuantan) 附近 — 真正的彭亨州中心，遠離 NS 重疊區
    minLat: 2.4583, maxLat: 4.7811, minLng: 101.3316, maxLng: 104.2233,
    fetchBox: { minLat: 3.00, maxLat: 4.50, minLng: 101.50, maxLng: 103.80 }, // 聚焦彭亨核心區，避開 NS 重疊帶
  },
  { name: 'Kedah', nameKey: 'subregion.my.kedah', center: [6.120, 100.370], minLat: 5.0763, maxLat: 6.5451, minLng: 99.6405, maxLng: 101.1279 },
  { name: 'Kelantan', nameKey: 'subregion.my.kelantan', center: [5.310, 102.140], minLat: 4.5463, maxLat: 6.2473, minLng: 101.3329, maxLng: 102.6665 },
  { name: 'Terengganu', nameKey: 'subregion.my.terengganu', center: [5.310, 103.130], minLat: 3.8812, maxLat: 5.9641, minLng: 102.3785, maxLng: 103.6906 },
  { name: 'Perlis', nameKey: 'subregion.my.perlis', center: [6.440, 100.200], minLat: 6.2533, maxLat: 6.7261, minLng: 100.1204, maxLng: 100.3707 },
  { name: 'Sabah', nameKey: 'subregion.my.sabah', center: [5.980, 116.070], minLat: 3.9027, maxLat: 8.3801, minLng: 113.5902, maxLng: 119.4700 },
  { name: 'Sarawak', nameKey: 'subregion.my.sarawak', center: [2.500, 111.500], minLat: 0.8538, maxLat: 5.1083, minLng: 109.5380, maxLng: 115.6780 },
  { name: 'Labuan', nameKey: 'subregion.my.labuan', center: [5.280, 115.240], minLat: 5.1367, maxLat: 5.4417, minLng: 115.0683, maxLng: 115.3333 },
];

// ===================== 新加坡 =====================
const SINGAPORE_SUB_REGIONS: SubRegion[] = [
  { name: 'Central', nameKey: 'subregion.sg.central', minLat: 1.25, maxLat: 1.35, minLng: 103.78, maxLng: 103.90 },
  { name: 'East', nameKey: 'subregion.sg.east', minLat: 1.30, maxLat: 1.40, minLng: 103.90, maxLng: 104.05 },
  { name: 'North', nameKey: 'subregion.sg.north', minLat: 1.40, maxLat: 1.48, minLng: 103.72, maxLng: 103.88 },
  { name: 'North-East', nameKey: 'subregion.sg.northeast', minLat: 1.33, maxLat: 1.43, minLng: 103.83, maxLng: 103.95 },
  { name: 'West', nameKey: 'subregion.sg.west', minLat: 1.20, maxLat: 1.42, minLng: 103.60, maxLng: 103.78 },
];

// ===================== 韓國 =====================
const KOREA_SUB_REGIONS: SubRegion[] = [
  { name: '서울특별시', nameKey: 'subregion.kr.seoul', minLat: 37.4133, maxLat: 37.7151, minLng: 126.7341, maxLng: 127.1839 },
  { name: '부산광역시', nameKey: 'subregion.kr.busan', minLat: 34.8799, maxLat: 35.3895, minLng: 128.7460, maxLng: 129.3140 },
  { name: '대구광역시', nameKey: 'subregion.kr.daegu', minLat: 35.7983, maxLat: 36.0532, minLng: 128.4017, maxLng: 128.7614 },
  { name: '인천광역시', nameKey: 'subregion.kr.incheon', minLat: 37.0565, maxLat: 37.7596, minLng: 124.6273, maxLng: 126.7807 },
  { name: '광주광역시', nameKey: 'subregion.kr.gwangju', minLat: 35.0960, maxLat: 35.2445, minLng: 126.7559, maxLng: 126.9753 },
  { name: '대전광역시', nameKey: 'subregion.kr.daejeon', minLat: 36.2013, maxLat: 36.4880, minLng: 127.2474, maxLng: 127.5586 },
  { name: '울산광역시', nameKey: 'subregion.kr.ulsan', minLat: 35.3667, maxLat: 35.7125, minLng: 128.9095, maxLng: 129.3617 },
  { name: '세종특별자치시', nameKey: 'subregion.kr.sejong', minLat: 36.4359, maxLat: 36.6862, minLng: 126.8489, maxLng: 127.0945 },
  { name: '경기도', nameKey: 'subregion.kr.gyeonggi', minLat: 36.8942, maxLat: 38.2849, minLng: 126.3867, maxLng: 127.6513 },
  { name: '강원특별자치도', nameKey: 'subregion.kr.gangwon', minLat: 37.0318, maxLat: 38.6133, minLng: 127.0506, maxLng: 129.3547 },
  { name: '충청북도', nameKey: 'subregion.kr.chungbuk', minLat: 36.0091, maxLat: 37.1445, minLng: 127.2863, maxLng: 128.6495 },
  { name: '충청남도', nameKey: 'subregion.kr.chungnam', minLat: 35.9730, maxLat: 37.0369, minLng: 125.9717, maxLng: 127.3236 },
  { name: '전북특별자치도', nameKey: 'subregion.kr.jeonbuk', minLat: 35.2900, maxLat: 36.1321, minLng: 126.3510, maxLng: 127.8901 },
  { name: '전라남도', nameKey: 'subregion.kr.jeonnam', minLat: 33.9583, maxLat: 35.5064, minLng: 125.0533, maxLng: 127.9217 },
  { name: '경상북도', nameKey: 'subregion.kr.gyeongbuk', minLat: 35.5750, maxLat: 37.0700, minLng: 128.0200, maxLng: 131.8700 },
  { name: '경상남도', nameKey: 'subregion.kr.gyeongnam', minLat: 34.5733, maxLat: 35.9056, minLng: 127.5569, maxLng: 129.2260 },
  { name: '제주특별자치도', nameKey: 'subregion.kr.jeju', minLat: 33.1060, maxLat: 33.5699, minLng: 126.1498, maxLng: 126.9780 },
];

// ===================== 泰國 =====================
const THAILAND_SUB_REGIONS: SubRegion[] = [
  { name: 'กรุงเทพมหานคร', nameKey: 'subregion.th.bangkok', minLat: 13.49, maxLat: 13.96, minLng: 100.33, maxLng: 100.94 },
  { name: 'ภาคกลาง', nameKey: 'subregion.th.central', minLat: 13.5, maxLat: 16.5, minLng: 99.0, maxLng: 101.5 },
  { name: 'ภาคเหนือ', nameKey: 'subregion.th.north', minLat: 16.5, maxLat: 20.5, minLng: 97.3, maxLng: 101.5 },
  { name: 'ภาคตะวันออกเฉียงเหนือ', nameKey: 'subregion.th.northeast', minLat: 14.0, maxLat: 18.5, minLng: 101.5, maxLng: 105.7 },
  { name: 'ภาคตะวันออก', nameKey: 'subregion.th.east', minLat: 12.0, maxLat: 14.5, minLng: 100.8, maxLng: 102.9 },
  { name: 'ภาคตะวันตก', nameKey: 'subregion.th.west', minLat: 13.0, maxLat: 16.5, minLng: 98.0, maxLng: 100.0 },
  { name: 'ภาคใต้', nameKey: 'subregion.th.south', minLat: 5.5, maxLat: 12.0, minLng: 98.0, maxLng: 102.5 },
];
// ===================== 越南 =====================
const VIETNAM_SUB_REGIONS: SubRegion[] = [
  { name: 'Hà Nội', nameKey: 'subregion.vn.hanoi', minLat: 20.56, maxLat: 21.39, minLng: 105.28, maxLng: 106.02 },
  { name: 'Miền Bắc', nameKey: 'subregion.vn.north', minLat: 18.0, maxLat: 23.4, minLng: 102.1, maxLng: 108.0 },
  { name: 'Miền Trung', nameKey: 'subregion.vn.central', minLat: 12.0, maxLat: 18.0, minLng: 105.5, maxLng: 109.5 },
  { name: 'Tây Nguyên', nameKey: 'subregion.vn.highlands', minLat: 11.0, maxLat: 15.5, minLng: 107.0, maxLng: 109.2 },
  { name: 'Thành phố Hồ Chí Minh', nameKey: 'subregion.vn.hcmc', minLat: 10.35, maxLat: 11.16, minLng: 106.35, maxLng: 107.03 },
  { name: 'Miền Nam', nameKey: 'subregion.vn.south', minLat: 8.4, maxLat: 12.0, minLng: 104.4, maxLng: 107.5 },
];

// ===================== 埃及 =====================
const EGYPT_SUB_REGIONS: SubRegion[] = [
  { name: 'القاهرة الكبرى', nameKey: 'subregion.eg.cairo', minLat: 29.75, maxLat: 30.35, minLng: 31.05, maxLng: 31.65 },
  { name: 'الدلتا', nameKey: 'subregion.eg.delta', minLat: 30.35, maxLat: 31.60, minLng: 29.80, maxLng: 32.30 },
  { name: 'الإسكندرية', nameKey: 'subregion.eg.alexandria', minLat: 31.05, maxLat: 31.35, minLng: 29.75, maxLng: 30.10 },
  { name: 'صعيد مصر', nameKey: 'subregion.eg.upper', minLat: 24.00, maxLat: 29.75, minLng: 30.50, maxLng: 33.00 },
  { name: 'قناة السويس', nameKey: 'subregion.eg.suez', minLat: 29.85, maxLat: 31.30, minLng: 32.15, maxLng: 32.60 },
  { name: 'سيناء', nameKey: 'subregion.eg.sinai', minLat: 27.70, maxLat: 31.30, minLng: 32.30, maxLng: 34.90 },
  { name: 'الصحراء الغربية', nameKey: 'subregion.eg.western_desert', minLat: 22.00, maxLat: 31.50, minLng: 25.00, maxLng: 30.50 },
];

// ===================== 希臘 =====================
const GREECE_SUB_REGIONS: SubRegion[] = [
  { name: 'Attica', nameKey: 'subregion.gr.attica', minLat: 35.82, maxLat: 38.34, minLng: 22.89, maxLng: 24.11 },
  { name: 'Thessaly & Central Greece', nameKey: 'subregion.gr.thessaly', minLat: 37.93, maxLat: 40.19, minLng: 21.12, maxLng: 24.69 },
  { name: 'Macedonia & Thrace', nameKey: 'subregion.gr.macedonia', minLat: 39.91, maxLat: 41.75, minLng: 21.70, maxLng: 26.64 },
  { name: 'Epirus & Western Macedonia', nameKey: 'subregion.gr.epirus', minLat: 38.94, maxLat: 40.95, minLng: 20.01, maxLng: 22.19 },
  { name: 'Peloponnese & Western Greece', nameKey: 'subregion.gr.peloponnese', minLat: 36.39, maxLat: 39.90, minLng: 19.37, maxLng: 23.45 },
  { name: 'Aegean Islands', nameKey: 'subregion.gr.aegean', minLat: 35.34, maxLat: 40.04, minLng: 24.10, maxLng: 29.65 },
  { name: 'Crete', nameKey: 'subregion.gr.crete', minLat: 34.80, maxLat: 35.70, minLng: 23.47, maxLng: 26.35 },
  { name: 'Mount Athos', nameKey: 'subregion.gr.athos', minLat: 40.11, maxLat: 40.45, minLng: 23.99, maxLng: 24.40 },
];

// ===================== 冰島 =====================
const ICELAND_SUB_REGIONS: SubRegion[] = [
  { name: 'Höfuðborgarsvæði', nameKey: 'subregion.is.capital', minLat: 63.83, maxLat: 64.38, minLng: -22.13, maxLng: -21.16 },
  { name: 'Suðurnes', nameKey: 'subregion.is.sudurnes', minLat: 63.80, maxLat: 64.08, minLng: -22.76, maxLng: -21.70 },
  { name: 'Suðurland', nameKey: 'subregion.is.south', minLat: 63.39, maxLat: 64.88, minLng: -21.91, maxLng: -17.26 },
  { name: 'Vesturland', nameKey: 'subregion.is.west', minLat: 64.30, maxLat: 65.51, minLng: -24.05, maxLng: -19.78 },
  { name: 'Vestfirðir', nameKey: 'subregion.is.westfjords', minLat: 64.96, maxLat: 66.47, minLng: -24.53, maxLng: -20.98 },
  { name: 'Norðurlandvestra', nameKey: 'subregion.is.northwest', minLat: 64.78, maxLat: 66.16, minLng: -21.11, maxLng: -18.28 },
  { name: 'Norðurlandeystra', nameKey: 'subregion.is.northeast', minLat: 64.41, maxLat: 66.56, minLng: -19.04, maxLng: -14.53 },
  { name: 'Austurland', nameKey: 'subregion.is.east', minLat: 63.10, maxLat: 66.18, minLng: -17.37, maxLng: -12.05 },
];

// ===================== 芬蘭 =====================
const FINLAND_SUB_REGIONS: SubRegion[] = [
  { name: 'Uusimaa', nameKey: 'subregion.fi.uusimaa', center: [60.296, 24.775], minLat: 59.7526, maxLat: 60.8391, minLng: 22.7964, maxLng: 26.7526 },
  { name: 'Southwest Finland', nameKey: 'subregion.fi.southwest_finland', center: [60.410, 22.461], minLat: 59.7210, maxLat: 61.0981, minLng: 21.0026, maxLng: 23.9192 },
  { name: 'Satakunta', nameKey: 'subregion.fi.satakunta', center: [61.592, 22.166], minLat: 60.8720, maxLat: 62.3120, minLng: 21.3214, maxLng: 23.0098 },
  { name: 'Kanta-Häme', nameKey: 'subregion.fi.kanta_hame', center: [60.937, 24.218], minLat: 60.5509, maxLat: 61.3227, minLng: 23.1361, maxLng: 25.2997 },
  { name: 'Pirkanmaa', nameKey: 'subregion.fi.pirkanmaa', center: [61.717, 23.769], minLat: 60.9426, maxLat: 62.4907, minLng: 22.5350, maxLng: 25.0035 },
  { name: 'Päijät-Häme', nameKey: 'subregion.fi.paijat_hame', center: [61.237, 25.686], minLat: 60.6735, maxLat: 61.7996, minLng: 24.8558, maxLng: 26.5161 },
  { name: 'Kymenlaakso', nameKey: 'subregion.fi.kymenlaakso', center: [60.782, 27.021], minLat: 60.2729, maxLat: 61.2911, minLng: 26.0428, maxLng: 27.9983 },
  { name: 'South Karelia', nameKey: 'subregion.fi.south_karelia', center: [61.266, 28.550], minLat: 60.6664, maxLat: 61.8655, minLng: 26.9543, maxLng: 30.1463 },
  { name: 'South Savo', nameKey: 'subregion.fi.south_savo', center: [61.903, 27.960], minLat: 61.1513, maxLat: 62.6540, minLng: 26.2228, maxLng: 29.6962 },
  { name: 'North Savo', nameKey: 'subregion.fi.north_savo', center: [63.145, 27.571], minLat: 62.2549, maxLat: 64.0344, minLng: 26.0381, maxLng: 29.1031 },
  { name: 'North Karelia', nameKey: 'subregion.fi.north_karelia', center: [62.802, 29.971], minLat: 61.7235, maxLat: 63.8813, minLng: 28.3584, maxLng: 31.5828 },
  { name: 'Central Finland', nameKey: 'subregion.fi.central_finland', center: [62.531, 25.398], minLat: 61.4502, maxLat: 63.6126, minLng: 24.0172, maxLng: 26.7785 },
  { name: 'South Ostrobothnia', nameKey: 'subregion.fi.south_ostrobothnia', center: [62.738, 23.057], minLat: 61.9803, maxLat: 63.4963, minLng: 21.5304, maxLng: 24.5835 },
  { name: 'Ostrobothnia', nameKey: 'subregion.fi.ostrobothnia', center: [62.941, 22.174], minLat: 61.9523, maxLat: 63.9292, minLng: 20.6005, maxLng: 23.7479 },
  { name: 'Central Ostrobothnia', nameKey: 'subregion.fi.central_ostrobothnia', center: [63.647, 23.909], minLat: 63.1186, maxLat: 64.1750, minLng: 22.7880, maxLng: 25.0302 },
  { name: 'North Ostrobothnia', nameKey: 'subregion.fi.north_ostrobothnia', center: [64.958, 26.820], minLat: 63.4300, maxLat: 66.4864, minLng: 23.5109, maxLng: 30.1289 },
  { name: 'Kainuu', nameKey: 'subregion.fi.kainuu', center: [64.595, 28.424], minLat: 63.6672, maxLat: 65.5220, minLng: 26.2919, maxLng: 30.5564 },
  { name: 'Lapland', nameKey: 'subregion.fi.lapland', center: [67.821, 25.294], minLat: 65.5500, maxLat: 70.0915, minLng: 20.5512, maxLng: 30.0359 },
  { name: 'Åland', nameKey: 'subregion.fi.aland', center: [60.200, 20.317], minLat: 59.7479, maxLat: 60.6521, minLng: 19.3047, maxLng: 21.3286 },
];

// ===================== 巴西 =====================
export const BRAZIL_SUB_REGIONS: SubRegion[] = [
  { name: '聖保羅州', nameKey: 'subregion.br.sao_paulo', minLat: -25.5, maxLat: -19.5, minLng: -53.5, maxLng: -44.0 },
  { name: '里約熱內盧州', nameKey: 'subregion.br.rio_de_janeiro', minLat: -23.5, maxLat: -20.5, minLng: -45.0, maxLng: -40.5 },
  { name: '巴拉那州', nameKey: 'subregion.br.parana', minLat: -26.8, maxLat: -22.5, minLng: -54.7, maxLng: -48.0 },
];

// ===================== 英國 =====================
export const UK_SUB_REGIONS: SubRegion[] = [
  { name: 'London', nameKey: 'subregion.gb.london', minLat: 51.3, maxLat: 51.7, minLng: -0.5, maxLng: 0.3 },
  { name: 'England', nameKey: 'subregion.gb.england', minLat: 49.9, maxLat: 55.8, minLng: -5.7, maxLng: 1.8 },
  { name: 'Scotland', nameKey: 'subregion.gb.scotland', minLat: 54.6, maxLat: 60.9, minLng: -8.6, maxLng: -0.7 },
  { name: 'Wales', nameKey: 'subregion.gb.wales', minLat: 51.3, maxLat: 53.4, minLng: -5.4, maxLng: -2.6 },
  { name: 'Northern Ireland', nameKey: 'subregion.gb.northern_ireland', minLat: 54.0, maxLat: 55.3, minLng: -8.2, maxLng: -5.4 },
];

// ===================== 美國 =====================
export const US_SUB_REGIONS: SubRegion[] = usStates.map((state) => ({
  name: state.name,
  nameKey: state.nameKey,
  center: state.center as [number, number],
  minLat: state.minLat,
  maxLat: state.maxLat,
  minLng: state.minLng,
  maxLng: state.maxLng,
}));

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
    subRegions: HK_SUB_REGIONS,
  },
  {
    code: 'KR',
    nameKey: 'region.KR',
    flag: '🇰🇷',
    center: [37.55, 126.99],
    subRegions: KOREA_SUB_REGIONS,
  },
  {
    code: 'MY',
    nameKey: 'region.MY',
    flag: '🇲🇾',
    center: [4.21, 101.97],
    subRegions: MALAYSIA_SUB_REGIONS,
  },
  {
    code: 'SG',
    nameKey: 'region.SG',
    flag: '🇸🇬',
    center: [1.3521, 103.8198],
    subRegions: SINGAPORE_SUB_REGIONS,
  },
  {
    code: 'TH',
    nameKey: 'region.TH',
    flag: '🇹🇭',
    center: [13.7563, 100.5018],
    subRegions: THAILAND_SUB_REGIONS,
  },
  {
    code: 'VN',
    nameKey: 'region.VN',
    flag: '🇻🇳',
    center: [14.0583, 108.2772],
    subRegions: VIETNAM_SUB_REGIONS,
  },
  {
    code: 'EG',
    nameKey: 'region.EG',
    flag: '🇪🇬',
    center: [26.8206, 30.8025],
    subRegions: EGYPT_SUB_REGIONS,
  },
  {
    code: 'GR',
    nameKey: 'region.GR',
    flag: '🇬🇷',
    center: [39.0742, 21.8243],
    subRegions: GREECE_SUB_REGIONS,
  },
  {
    code: 'IS',
    nameKey: 'region.IS',
    flag: '🇮🇸',
    center: [64.9631, -19.0208],
    subRegions: ICELAND_SUB_REGIONS,
  },
  {
    code: 'FI',
    nameKey: 'region.FI',
    flag: '🇫🇮',
    center: [64.0, 26.0],
    subRegions: FINLAND_SUB_REGIONS,
  },
  {
    code: 'BR',
    nameKey: 'region.BR',
    flag: '🇧🇷',
    center: [-14.235, -51.925],
    subRegions: BRAZIL_SUB_REGIONS,
  },
  {
    code: 'US',
    nameKey: 'region.US',
    flag: '🇺🇸',
    center: [39.8283, -98.5795],
    subRegions: US_SUB_REGIONS,
  },
  {
    code: 'GB',
    nameKey: 'region.GB',
    flag: '🇬🇧',
    center: [55.3781, -3.4360],
    subRegions: UK_SUB_REGIONS,
  },
];

/**
 * 地區分組：用於 UI 呈現
 */
export interface RegionGroup {
  labelKey: string;  // i18n key
  codes: string[];   // region codes in this group
}

export const REGION_GROUPS: RegionGroup[] = [
  { labelKey: 'region_group.east_asia', codes: ['TW', 'JP', 'HK', 'KR'] },
  { labelKey: 'region_group.southeast_asia', codes: ['MY', 'SG', 'TH', 'VN'] },
  { labelKey: 'region_group.middle_east_africa', codes: ['EG'] },
  { labelKey: 'region_group.europe', codes: ['GB', 'GR', 'IS', 'FI'] },
  { labelKey: 'region_group.americas', codes: ['BR', 'US'] },
];

export function getSubRegionFromCoords(regionCode: string, lat: number, lng: number): string {
  const region = ALL_REGIONS.find(r => r.code === regionCode);
  if (!region || region.subRegions.length === 0) return '其他';

  // 取得子區域的代表中心點（優先使用明確設定的 center，否則用 bbox 中心）
  const getCenter = (sr: SubRegion): [number, number] => {
    if (sr.center) return sr.center;
    return [(sr.minLat + sr.maxLat) / 2, (sr.minLng + sr.maxLng) / 2];
  };

  // 收集所有 bbox 命中的子區域
  const matches: SubRegion[] = [];
  for (const sr of region.subRegions) {
    if (lat >= sr.minLat && lat <= sr.maxLat && lng >= sr.minLng && lng <= sr.maxLng) {
      // 如果有自定義邊界檢查，且該檢查拒絕了這個座標，就跳過
      if (sr.customBoundsCheck && !sr.customBoundsCheck(lat, lng)) continue;
      matches.push(sr);
    }
  }

  // 如果只有一個命中，直接回傳
  if (matches.length === 1) return matches[0].name;

  // 如果有多個命中（bbox 重疊），用「距離代表中心點最近」決定歸屬
  if (matches.length > 1) {
    let minDist = Infinity;
    let best = matches[0].name;
    for (const sr of matches) {
      const [cLat, cLng] = getCenter(sr);
      const dist = haversineMeters(lat, lng, cLat, cLng);
      if (dist < minDist) {
        minDist = dist;
        best = sr.name;
      }
    }
    return best;
  }

  // 沒有任何 bbox 命中 → fallback：歸類給中心點距離最近的子區域
  let minDist = Infinity;
  let nearestSubRegion = '其他';

  for (const sr of region.subRegions) {
    const [cLat, cLng] = getCenter(sr);
    const dist = haversineMeters(lat, lng, cLat, cLng);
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
 * 根據子區域原文名稱取得 i18n key，用於翻譯顯示
 */
export function getSubRegionNameKey(regionCode: string, subRegionName: string): string | undefined {
  const region = ALL_REGIONS.find(r => r.code === regionCode);
  return region?.subRegions.find(sr => sr.name === subRegionName)?.nameKey;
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
