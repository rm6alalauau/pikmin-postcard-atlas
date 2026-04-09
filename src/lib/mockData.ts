// =============================================
// Mock Data for UI Development
// Uses real Taiwan landmarks as Pikmin Bloom postcards
// =============================================

import { Postcard, Holder } from '@/types';

export const MOCK_POSTCARDS: Postcard[] = [
  {
    guid: 'a1b2c3d4-001',
    name: '台北101觀景台',
    lat: 25.0339,
    lng: 121.5645,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c9/Taipei_101_from_afar.jpg/800px-Taipei_101_from_afar.jpg',
    tags: ['地標', '台北', '熱門'],
  },
  {
    guid: 'a1b2c3d4-002',
    name: '中正紀念堂',
    lat: 25.0348,
    lng: 121.5218,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/%E4%B8%AD%E6%AD%A3%E7%B4%80%E5%BF%B5%E5%A0%82%E6%AD%A3%E9%9D%A2%E7%85%A7.jpg/800px-%E4%B8%AD%E6%AD%A3%E7%B4%80%E5%BF%B5%E5%A0%82%E6%AD%A3%E9%9D%A2%E7%85%A7.jpg',
    tags: ['歷史', '台北', '必訪'],
  },
  {
    guid: 'a1b2c3d4-003',
    name: '龍山寺',
    lat: 25.0372,
    lng: 121.4998,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Longshan_Temple_-_Right.jpg/800px-Longshan_Temple_-_Right.jpg',
    tags: ['寺廟', '台北', '古蹟'],
  },
  {
    guid: 'a1b2c3d4-004',
    name: '淡水紅毛城',
    lat: 25.1759,
    lng: 121.4328,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c3/Fort_San_Domingo.jpg/800px-Fort_San_Domingo.jpg',
    tags: ['古蹟', '新北', '紅毛城'],
  },
  {
    guid: 'a1b2c3d4-005',
    name: '九份老街',
    lat: 25.1093,
    lng: 121.8443,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/40/Jiufen_street_(5918827921).jpg/800px-Jiufen_street_(5918827921).jpg',
    tags: ['老街', '新北', '美食', '熱門'],
  },
  {
    guid: 'a1b2c3d4-006',
    name: '國立故宮博物院',
    lat: 25.1024,
    lng: 121.5485,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f5/National_Palace_Museum%2C_Taipei_%28ROC%29.jpg/800px-National_Palace_Museum%2C_Taipei_%28ROC%29.jpg',
    tags: ['博物館', '台北', '歷史'],
  },
  {
    guid: 'a1b2c3d4-007',
    name: '高雄85大樓',
    lat: 22.6119,
    lng: 120.2987,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/85_Sky_Tower_2015.jpg/400px-85_Sky_Tower_2015.jpg',
    tags: ['地標', '高雄', '高樓'],
  },
  {
    guid: 'a1b2c3d4-008',
    name: '墾丁國家公園',
    lat: 21.9467,
    lng: 120.7975,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/Kenting_National_Park_coast.jpg/800px-Kenting_National_Park_coast.jpg',
    tags: ['自然', '屏東', '海灘', '熱門'],
  },
  {
    guid: 'a1b2c3d4-009',
    name: '日月潭',
    lat: 23.8491,
    lng: 120.9188,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Sun_Moon_Lake_Ita_Thao_Pier.jpg/800px-Sun_Moon_Lake_Ita_Thao_Pier.jpg',
    tags: ['自然', '南投', '湖泊', '必訪'],
  },
  {
    guid: 'a1b2c3d4-010',
    name: '阿里山森林遊樂區',
    lat: 23.5114,
    lng: 120.7025,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5f/Alishan_Forest_Railway_2014.jpg/800px-Alishan_Forest_Railway_2014.jpg',
    tags: ['自然', '嘉義', '森林', '日出'],
  },
  {
    guid: 'a1b2c3d4-011',
    name: '太魯閣國家公園',
    lat: 24.1587,
    lng: 121.5191,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Taroko_gorge.jpg/800px-Taroko_gorge.jpg',
    tags: ['自然', '花蓮', '峽谷', '必訪'],
  },
  {
    guid: 'a1b2c3d4-012',
    name: '台南赤崁樓',
    lat: 22.9975,
    lng: 120.2027,
    image_url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Chihkan_Tower%2C_Tainan_%28Taiwan%29.jpg/800px-Chihkan_Tower%2C_Tainan_%28Taiwan%29.jpg',
    tags: ['古蹟', '台南', '歷史'],
  },
];

export const MOCK_HOLDERS: Holder[] = [
  {
    id: 'h-001',
    postcard_guid: 'a1b2c3d4-001',
    user_id: 'u-001',
    nickname: '皮克敏大師',
    friend_code: '1234-5678-9012',
    note: '每天送禮，歡迎互加！',
    is_active: true,
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2 hours ago
  },
  {
    id: 'h-002',
    postcard_guid: 'a1b2c3d4-001',
    user_id: 'u-002',
    nickname: '花花世界',
    friend_code: '9876-5432-1098',
    note: '找蘑菇隊友',
    is_active: true,
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1 day ago
  },
  {
    id: 'h-003',
    postcard_guid: 'a1b2c3d4-001',
    user_id: 'u-003',
    nickname: '走路達人',
    friend_code: '5555-6666-7777',
    note: '',
    is_active: true,
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(), // 5 days ago
  },
  {
    id: 'h-004',
    postcard_guid: 'a1b2c3d4-002',
    user_id: 'u-001',
    nickname: '皮克敏大師',
    friend_code: '1234-5678-9012',
    note: '每天送禮！',
    is_active: true,
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
  {
    id: 'h-005',
    postcard_guid: 'a1b2c3d4-005',
    user_id: 'u-004',
    nickname: '九份旅人',
    friend_code: '1111-2222-3333',
    note: '住九份附近，天天送！',
    is_active: true,
    updated_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
];

// All unique tags from postcards
export const ALL_TAGS = Array.from(
  new Set(MOCK_POSTCARDS.flatMap((p) => p.tags))
).sort();

// Helper: calculate distance between two points (Haversine)
export function calcDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

export function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  const months = Math.floor(days / 30);
  return `${months} 個月前`;
}
