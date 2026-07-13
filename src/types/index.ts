// =============================================
// Pikmin Postcard Hub - Type Definitions
// =============================================

export interface Postcard {
  guid: string;
  name: string;
  lat: number;
  lng: number;
  image_url: string;
  tags: string[];
  country_code?: string;
  distance_m?: number; // populated by PostGIS query
  sub_region?: string; // populated by DB classification
}

export interface Holder {
  id: string;
  postcard_guid: string;
  user_id: string;
  nickname: string;
  friend_code: string;
  note: string;
  is_active: boolean;
  updated_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  default_friend_code: string;
  nickname: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type ViewMode = 'map' | 'list';

export type NavTab = 'radar' | 'explore' | 'profile';

export interface WishlistItem {
  postcard_guid: string;
  is_public: boolean;
  created_at: string;
  // Joined postcard data
  guid: string;
  name: string;
  lat: number;
  lng: number;
  image_url: string;
  tags: string[];
  country_code?: string;
  sub_region?: string;
}
