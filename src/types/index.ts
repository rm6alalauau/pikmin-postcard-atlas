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
  distance_m?: number; // populated by PostGIS query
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
