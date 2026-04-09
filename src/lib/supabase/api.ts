// =============================================
// Pikmin Postcard Hub - API Layer
// Public read queries go through Cloudflare Pages Functions proxy (Turnstile-protected)
// Authenticated write operations go directly to Supabase (RLS-protected)
// =============================================

import { createClient } from './client';
import type { Postcard, Holder } from '@/types';

export interface Feedback {
  id: string;
  type: string;
  content: string;
  discord_image_url: string | null;
  status: string;
  admin_reply: string | null;
  created_at: string;
}

const supabase = createClient();

// =============================================
// Turnstile token injection
// =============================================

/** Shared reference to the Turnstile getToken function, injected by TurnstileProvider */
let _getToken: (() => Promise<string | null>) | null = null;

/** Called by TurnstileProvider to register its getToken method */
export function registerTurnstileGetter(fn: () => Promise<string | null>) {
  _getToken = fn;
}

/** Get a Turnstile token, or null if not available */
async function getTurnstileToken(): Promise<string | null> {
  if (!_getToken) return null;
  return _getToken();
}

/** Construct headers with Turnstile token for proxy requests */
async function proxyHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await getTurnstileToken();
  if (token) {
    headers['X-Turnstile-Token'] = token;
  }
  return headers;
}

/**
 * Smart proxy fetch: automatically retries on 403 (Turnstile not ready yet).
 * This handles the race condition where API calls fire before Turnstile widget loads.
 */
async function proxyFetch(url: string, options: RequestInit & { retries?: number } = {}): Promise<Response> {
  const maxRetries = options.retries ?? 2;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const headers = await proxyHeaders();
    const res = await fetch(url, { ...options, headers: { ...headers, ...(options.headers as Record<string, string> || {}) } });

    if (res.status === 403 && attempt < maxRetries) {
      // Turnstile token was missing or invalid — wait and retry
      console.log(`Proxy 403 on ${url}, retrying in ${(attempt + 1) * 2}s (Turnstile may still be loading)...`);
      await new Promise((r) => setTimeout(r, (attempt + 1) * 2000));
      continue;
    }

    return res;
  }

  // Should never reach here, but just in case
  return fetch(url, { ...options, headers: await proxyHeaders() });
}

// =============================================
// Utility
// =============================================

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// =============================================
// PUBLIC READ APIs — routed through proxy
// =============================================

/**
 * 取得附近明信片（透過 Proxy → Supabase RPC: nearby_postcards）
 * 具有 3 次階梯式重試機制，應對 Supabase 免費版冷啟動問題
 */
export async function fetchNearbyPostcards(
  userLat: number,
  userLng: number,
  radiusM: number
): Promise<(Postcard & { distance_m: number; holder_count: number })[]> {
  const mapRow = (row: Record<string, unknown>) => ({
    guid: row.guid as string,
    name: row.name as string,
    lat: (row.latitude ?? row.lat) as number,
    lng: (row.longitude ?? row.lng) as number,
    image_url: row.image_url as string,
    tags: (row.tags as string[]) || [],
    distance_m: row.distance_m as number,
    holder_count: (row.holder_count as number) || 0,
  });

  const delays = [2500, 4000, 5500];

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const res = await proxyFetch('/api/postcards/nearby', {
        method: 'POST',
        body: JSON.stringify({ user_lat: userLat, user_lng: userLng, radius_m: radiusM }),
      });

      if (!res.ok) {
        throw new Error(`Proxy error: ${res.status}`);
      }

      const data = await res.json();
      if (Array.isArray(data)) {
        if (data.length === 0 && attempt < delays.length) {
          console.log(`Radar effort ${attempt + 1}: 0 results, retrying after ${delays[attempt]}ms...`);
          await new Promise((r) => setTimeout(r, delays[attempt]));
          continue;
        }
        return data.map(mapRow);
      }
    } catch (err) {
      console.warn(`Nearby attempt ${attempt + 1} failed:`, err);
      if (attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
    }
  }

  // Fallback: if proxy fails completely, return empty
  console.error('All nearby_postcards proxy attempts failed');
  return [];
}

/**
 * 取得隨機排序的明信片 (透過 Proxy → Supabase RPC)
 */
export async function fetchRandomPostcards(params?: {
  limit?: number;
  tag?: string | null;
  minLat?: number;
  maxLat?: number;
  minLng?: number;
  maxLng?: number;
}): Promise<Postcard[]> {
  try {
    const res = await proxyFetch('/api/postcards/random', {
      method: 'POST',
      body: JSON.stringify({
        p_limit: params?.limit ?? 50,
        p_tag: params?.tag ?? null,
        p_min_lat: params?.minLat ?? null,
        p_max_lat: params?.maxLat ?? null,
        p_min_lng: params?.minLng ?? null,
        p_max_lng: params?.maxLng ?? null,
      }),
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return data.map((row: Record<string, unknown>) => ({
      guid: row.guid as string,
      name: row.name as string,
      lat: (row.latitude ?? row.lat) as number,
      lng: (row.longitude ?? row.lng) as number,
      image_url: row.image_url as string,
      tags: (row.tags as string[]) || [],
    }));
  } catch (err) {
    console.warn('fetchRandomPostcards proxy failed:', err);
    return [];
  }
}

/**
 * 取得所有明信片（用於探索畫廊）— 仍走 Proxy
 * 使用 random RPC 搭配高 limit，因為我們不需要 "order by name"
 */
export async function fetchAllPostcards(): Promise<Postcard[]> {
  return fetchRandomPostcards({ limit: 5000 });
}

/**
 * 取得所有不重複的標籤 (透過 Proxy)
 */
export async function fetchAllTags(): Promise<string[]> {
  try {
    const res = await proxyFetch('/api/postcards/tags', {
      method: 'GET',
    });

    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn('fetchAllTags proxy failed:', err);
    return [];
  }
}

/**
 * 依關鍵字搜尋明信片名稱 (透過 Proxy)
 */
export async function searchPostcards(keyword: string, limit: number = 50): Promise<Postcard[]> {
  const delays = [2000, 3500, 5000];

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const res = await proxyFetch('/api/postcards/search', {
        method: 'POST',
        body: JSON.stringify({ keyword, limit }),
      });

      if (!res.ok) throw new Error(`Proxy error: ${res.status}`);
      const data = await res.json();

      if (Array.isArray(data)) {
        return data.map((p: Record<string, unknown>) => ({
          guid: p.guid as string,
          name: p.name as string,
          lat: (p.latitude ?? p.lat) as number,
          lng: (p.longitude ?? p.lng) as number,
          image_url: p.image_url as string,
          tags: (p.tags as string[]) || [],
        }));
      }
    } catch (err) {
      console.warn(`Search attempt ${attempt + 1} failed:`, err);
      if (attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
    }
  }

  console.error('Failed to search postcards after retries');
  return [];
}

/**
 * 取得某張明信片的持有者清單 (透過 Proxy)
 */
export async function fetchHolders(postcardGuid: string): Promise<Holder[]> {
  try {
    const res = await proxyFetch('/api/postcards/holders', {
      method: 'POST',
      body: JSON.stringify({ postcard_guid: postcardGuid }),
    });

    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn('fetchHolders proxy failed:', err);
    return [];
  }
}

/**
 * 根據 GUID 單獨撈取一張明信片 (透過 Proxy)
 */
export async function fetchPostcardByGuid(guid: string): Promise<Postcard | null> {
  try {
    const res = await proxyFetch('/api/postcards/detail', {
      method: 'POST',
      body: JSON.stringify({ guid }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return { ...data, lat: data.latitude, lng: data.longitude };
  } catch (err) {
    console.warn('fetchPostcardByGuid proxy failed:', err);
    return null;
  }
}

/**
 * 撈取熱門明信片 (透過 Proxy → Supabase RPC)
 */
export async function fetchTrendingPostcards(limit: number = 50): Promise<Postcard[]> {
  const delays = [2500, 4000, 5500];

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const res = await proxyFetch('/api/postcards/trending', {
        method: 'POST',
        body: JSON.stringify({ p_limit: limit }),
      });

      if (!res.ok) throw new Error(`Proxy error: ${res.status}`);
      const data = await res.json();

      if (Array.isArray(data)) {
        if (data.length === 0 && attempt < delays.length) {
          console.log(`Trending effort ${attempt + 1}: 0 results, retrying...`);
          await new Promise((r) => setTimeout(r, delays[attempt]));
          continue;
        }
        return data.map((row: Record<string, unknown>) => ({
          guid: row.guid as string,
          name: row.name as string,
          lat: (row.latitude ?? row.lat) as number,
          lng: (row.longitude ?? row.lng) as number,
          image_url: row.image_url as string,
          tags: (row.tags as string[]) || [],
          holder_count: (row.recent_holder_count ?? row.holder_count ?? 0) as number,
        }));
      }
    } catch (err) {
      console.warn(`Trending attempt ${attempt + 1} failed:`, err);
      if (attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
    }
  }

  console.warn('Trending RPC returned zero or failed after retries');
  return [];
}

/**
 * 明信片總數 (透過 Proxy)
 */
export async function fetchPostcardCount(): Promise<number> {
  try {
    const res = await proxyFetch('/api/postcards/count', {
      method: 'GET',
    });

    if (!res.ok) return 0;
    const data = await res.json();
    return data?.count ?? 0;
  } catch {
    return 0;
  }
}

// =============================================
// AUTHENTICATED WRITE APIs — direct to Supabase (RLS-protected)
// These require the user's auth token, which the proxy doesn't need to know about.
// =============================================

/**
 * 新增持有者（需要使用者登入後呼叫）
 */
export async function addHolder(
  postcardGuid: string,
  nickname: string,
  friendCode: string,
  note: string
): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) {
    return { success: false, error: '請先登入' };
  }

  const { error } = await supabase.from('holders').insert({
    postcard_guid: postcardGuid,
    user_id: userData.user.id,
    nickname,
    friend_code: friendCode,
    note,
  });

  if (error) {
    console.error('Failed to add holder:', error);
    return { success: false, error: error.message };
  }

  return { success: true };
}

/**
 * 抓取使用者本人所有上架的明信片（用於個人背包）
 * JOIN postcards 取得關聯的明信片圖片與名稱
 */
export async function fetchUserPostcards(): Promise<(Postcard & { is_active: boolean })[]> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return [];

  const { data, error } = await supabase
    .from('holders')
    .select(`
      is_active,
      postcards (
        guid,
        name,
        tags,
        image_url,
        latitude,
        longitude
      )
    `)
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.error('Failed to fetch user postcards:', error);
    return [];
  }

  return data
    .filter(row => row.postcards !== null)
    .map(row => {
      // @ts-ignore
      const p = Array.isArray(row.postcards) ? row.postcards[0] : row.postcards;
      return {
        ...p,
        lat: p.latitude,
        lng: p.longitude,
        is_active: row.is_active,
      };
    });
}

/**
 * 切換某張使用者的明信片活躍狀態 (isOn)
 */
export async function toggleHolderActive(postcardGuid: string, isActive: boolean): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入' };

  const { error } = await supabase
    .from('holders')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('postcard_guid', postcardGuid)
    .eq('user_id', userData.user.id);

  if (error) {
    console.error('Failed to toggle active:', error);
    return { success: false, error: error.message };
  }
  return { success: true };
}

/**
 * 徹底刪除使用者的明信片持有紀錄
 */
export async function removeHolder(postcardGuid: string): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入' };

  const { data, error } = await supabase
    .from('holders')
    .delete()
    .eq('postcard_guid', postcardGuid)
    .eq('user_id', userData.user.id)
    .select();

  if (error) {
    console.error('Failed to delete holder:', error);
    return { success: false, error: error.message };
  }

  if (!data || data.length === 0) {
    return { 
      success: false, 
      error: '刪除請求被資料庫安全規則(RLS)無聲阻擋！\n\n檢查步驟：\n進入 Supabase Policy 將 DELETE 條件改為乾淨的：\nauth.uid() = user_id\n(不要有 SELECT 等外掛字眼)' 
    };
  }

  return { success: true };
}

/**
 * 新增明信片標籤 (呼叫 RPC — 需登入)
 */
export async function addPostcardTag(postcardGuid: string, tag: string): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入才能新增標籤' };

  try {
    const { error } = await supabase.rpc('add_postcard_tag', {
      p_guid: postcardGuid,
      p_tag: tag.trim(),
    });

    if (error) throw error;
    return { success: true };
  } catch (err: any) {
    console.error('Failed to add tag:', err);
    return { success: false, error: err.message || '新增標籤失敗' };
  }
}

/**
 * 檢舉/移除明信片標籤 (寫入 tag_reports — 需登入)
 */
export async function reportPostcardTag(postcardGuid: string, tag: string): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入' };

  try {
    const { error } = await supabase
      .from('tag_reports')
      .insert({
        postcard_guid: postcardGuid,
        tag: tag,
        user_id: userData.user.id,
      });

    if (error) {
      if (error.code === '23505') {
        return { success: false, error: '您已經檢舉過這個標籤了' };
      }
      throw error;
    }
    return { success: true };
  } catch (err: any) {
    console.error('Failed to report tag:', err);
    return { success: false, error: err.message || '檢舉標籤失敗' };
  }
}

/**
 * 抓取使用者本人送出的所有回報與建議單 (需登入)
 */
export async function fetchUserFeedbacks(): Promise<Feedback[]> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return [];

  const { data, error } = await supabase
    .from('feedbacks')
    .select('*')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.error('Failed to fetch user feedbacks:', error);
    return [];
  }

  return data as Feedback[];
}
