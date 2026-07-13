// =============================================
// Pikmin Postcard Hub - API Layer
// Activity data is read and written directly through Supabase RLS.
// The large postcard catalog is loaded from the user's local IndexedDB cache.
// =============================================

import { createClient } from './client';
import type { Postcard, Holder, WishlistItem } from '@/types';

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

function postcardSnapshot(postcard: Postcard) {
  return {
    postcard_guid: postcard.guid,
    postcard_name: postcard.name,
    postcard_latitude: postcard.lat,
    postcard_longitude: postcard.lng,
    postcard_image_url: postcard.image_url || '',
    postcard_tags: postcard.tags || [],
    postcard_country_code: postcard.country_code || null,
    postcard_sub_region: postcard.sub_region || null,
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

// =============================================
// COMMUNITY READ APIs
// =============================================

/**
 * 取得某張明信片的持有者清單
 */
export async function fetchHolders(postcardGuid: string): Promise<Holder[]> {
  const { data, error } = await supabase
    .from('holders')
    .select('id,postcard_guid,user_id,nickname,friend_code,note,is_active,updated_at')
    .eq('postcard_guid', postcardGuid)
    .eq('is_active', true)
    .order('updated_at', { ascending: false });

  if (error) {
    console.warn('Failed to fetch holders:', error);
    return [];
  }
  return (data || []) as Holder[];
}

export async function fetchCommunityTags(postcardGuid: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('postcard_tag_data')
    .select('tags')
    .eq('postcard_guid', postcardGuid)
    .maybeSingle();

  if (error) {
    console.warn('Failed to fetch community tags:', error);
    return [];
  }
  return Array.isArray(data?.tags) ? data.tags : [];
}

/**
 * 撈取熱門明信片
 */
export async function fetchTrendingPostcards(params?: {
  limit?: number;
  minLat?: number;
  maxLat?: number;
  minLng?: number;
  maxLng?: number;
  countryCode?: string | null;
  subRegion?: string | null;
}): Promise<Postcard[]> {
  const limit = params?.limit ?? 50;

  try {
    const { data, error } = await supabase.rpc('get_trending_postcards', {
        p_limit: limit,
        p_min_lat: params?.minLat ?? null,
        p_max_lat: params?.maxLat ?? null,
        p_min_lng: params?.minLng ?? null,
        p_max_lng: params?.maxLng ?? null,
        p_country_code: params?.countryCode ?? null,
        p_sub_region: params?.subRegion ?? null,
    });
    if (error) throw error;

    if (Array.isArray(data)) {
      return data.map((row: Record<string, unknown>) => ({
        guid: (row.out_guid ?? row.guid) as string,
        name: (row.out_name ?? row.name) as string,
        lat: (row.out_latitude ?? row.latitude ?? row.lat) as number,
        lng: (row.out_longitude ?? row.longitude ?? row.lng) as number,
        image_url: (row.out_image_url ?? row.image_url) as string,
        tags: (row.out_tags as string[]) || (row.tags as string[]) || [],
        country_code: (row.out_country_code as string) || (row.country_code as string) || undefined,
        sub_region: (row.out_sub_region as string) || (row.sub_region as string) || undefined,
        holder_count: (row.out_recent_holder_count ?? row.recent_holder_count ?? row.out_holder_count ?? row.holder_count ?? 0) as number,
      }));
    }
  } catch (err) {
    console.warn('Trending fetch failed:', err);
  }

  return [];
}

// =============================================
// AUTHENTICATED WRITE APIs — direct to Supabase (RLS-protected)
// =============================================

/**
 * 新增持有者（需要使用者登入後呼叫）
 */
export async function addHolder(
  postcard: Postcard,
  nickname: string,
  friendCode: string,
  note: string
): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) {
    return { success: false, error: '請先登入' };
  }

  // Validate required fields
  const trimmedNickname = nickname.trim();
  const trimmedFriendCode = friendCode.trim();
  if (!trimmedNickname || !trimmedFriendCode) {
    return { success: false, error: '暱稱與好友代碼為必填' };
  }

  const { error } = await supabase.from('holders').insert({
    ...postcardSnapshot(postcard),
    user_id: userData.user.id,
    nickname: trimmedNickname,
    friend_code: trimmedFriendCode,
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
 * 明信片資訊直接來自 holders 的快照欄位
 */
export async function fetchUserPostcards(): Promise<(Postcard & { is_active: boolean })[]> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return [];

  const { data, error } = await supabase
    .from('holders')
    .select(`
      postcard_guid,
      postcard_name,
      postcard_latitude,
      postcard_longitude,
      postcard_image_url,
      postcard_tags,
      postcard_country_code,
      postcard_sub_region,
      is_active
    `)
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.error('Failed to fetch user postcards:', error);
    return [];
  }

  return data
    .filter(row => row.postcard_name !== null)
    .map(row => ({
      guid: row.postcard_guid,
      name: row.postcard_name,
      lat: row.postcard_latitude,
      lng: row.postcard_longitude,
      image_url: row.postcard_image_url || '',
      tags: row.postcard_tags || [],
      country_code: row.postcard_country_code || undefined,
      sub_region: row.postcard_sub_region || undefined,
      is_active: row.is_active,
    }));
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
export async function addPostcardTag(postcard: Postcard, tag: string): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入才能新增標籤' };

  try {
    const { error } = await supabase.rpc('add_postcard_tag_snapshot', {
      p_guid: postcard.guid,
      p_tag: tag.trim(),
      p_name: postcard.name,
      p_latitude: postcard.lat,
      p_longitude: postcard.lng,
      p_image_url: postcard.image_url || '',
      p_country_code: postcard.country_code || null,
      p_sub_region: postcard.sub_region || null,
    });

    if (error) throw error;
    return { success: true };
  } catch (err: unknown) {
    console.error('Failed to add tag:', err);
    return { success: false, error: errorMessage(err, '新增標籤失敗') };
  }
}

/**
 * 檢舉/移除明信片標籤 (寫入 tag_reports — 需登入)
 */
export async function reportPostcardTag(postcard: Postcard, tag: string): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入' };

  try {
    const { error } = await supabase
      .from('tag_reports')
      .insert({
        ...postcardSnapshot(postcard),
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
  } catch (err: unknown) {
    console.error('Failed to report tag:', err);
    return { success: false, error: errorMessage(err, '檢舉標籤失敗') };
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

/**
 * 刪除使用者本人送出的回報單 (需登入，且限「處理中」)
 */
export async function deleteUserFeedback(feedbackId: string): Promise<{ success: boolean; error?: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) return { success: false, error: '請先登入' };

  try {
    const res = await fetch(`/api/feedback-delete?id=${feedbackId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${sessionData.session.access_token}`
      }
    });

    const data = await res.json();
    if (res.ok && data.success) {
      return { success: true };
    } else {
      return { success: false, error: data.error || '刪除失敗' };
    }
  } catch (err: unknown) {
    console.error('Failed to delete feedback:', err);
    return { success: false, error: '網路錯誤' };
  }
}

// =============================================
// Wishlist (願望清單)
// =============================================

/**
 * 將明信片加入願望清單
 */
export async function addToWishlist(
  postcard: Postcard,
  isPublic: boolean = true
): Promise<{ success: boolean; already_exists?: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入' };

  try {
    const { error } = await supabase.from('wishlists').insert({
      ...postcardSnapshot(postcard),
      user_id: userData.user.id,
      is_public: isPublic,
    });

    if (error?.code === '23505') return { success: true, already_exists: true };
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err, '加入失敗') };
  }
}

/**
 * 從願望清單移除
 */
export async function removeFromWishlist(
  postcardGuid: string
): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入' };

  try {
    const { error } = await supabase
      .from('wishlists')
      .delete()
      .eq('postcard_guid', postcardGuid)
      .eq('user_id', userData.user.id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err, '移除失敗') };
  }
}

/**
 * 取得使用者的願望清單
 */
export async function fetchUserWishlist(): Promise<WishlistItem[]> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return [];

  try {
    const { data, error } = await supabase
      .from('wishlists')
      .select(`
        postcard_guid,
        postcard_name,
        postcard_latitude,
        postcard_longitude,
        postcard_image_url,
        postcard_tags,
        postcard_country_code,
        postcard_sub_region,
        is_public,
        created_at
      `)
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return (data || [])
      .filter(row => row.postcard_name !== null)
      .map(row => ({
        postcard_guid: row.postcard_guid,
        is_public: row.is_public,
        created_at: row.created_at,
        guid: row.postcard_guid,
        name: row.postcard_name,
        lat: row.postcard_latitude,
        lng: row.postcard_longitude,
        image_url: row.postcard_image_url || '',
        tags: row.postcard_tags || [],
        country_code: row.postcard_country_code || undefined,
        sub_region: row.postcard_sub_region || undefined,
      }));
  } catch (err) {
    console.warn('fetchUserWishlist failed:', err);
    return [];
  }
}

/**
 * 取得某張明信片的公開願望數量 + 當前使用者是否已加入
 */
export async function fetchWishlistCount(
  postcardGuid: string
): Promise<{ count: number; user_wishlisted: boolean }> {
  const { data: userData } = await supabase.auth.getUser();

  try {
    const { count, error: countError } = await supabase
      .from('wishlists')
      .select('id', { count: 'exact', head: true })
      .eq('postcard_guid', postcardGuid)
      .eq('is_public', true);
    if (countError) throw countError;

    let userWishlisted = false;
    if (userData?.user) {
      const { data, error } = await supabase
        .from('wishlists')
        .select('id')
        .eq('postcard_guid', postcardGuid)
        .eq('user_id', userData.user.id)
        .limit(1);
      if (error) throw error;
      userWishlisted = Boolean(data?.length);
    }

    return { count: count || 0, user_wishlisted: userWishlisted };
  } catch {
    return { count: 0, user_wishlisted: false };
  }
}

/**
 * 切換願望清單項目的公開/私人狀態
 */
export async function toggleWishlistPublic(
  postcardGuid: string,
  isPublic: boolean
): Promise<{ success: boolean; error?: string }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, error: '請先登入' };

  const { error } = await supabase
    .from('wishlists')
    .update({ is_public: isPublic })
    .eq('postcard_guid', postcardGuid)
    .eq('user_id', userData.user.id);

  if (error) {
    console.error('Failed to toggle wishlist public:', error);
    return { success: false, error: error.message };
  }
  return { success: true };
}

// =============================================
// Holders 空白資料回填
// =============================================

/**
 * 將使用者的 nickname + friend_code 回填到自己所有空白的 holders 紀錄
 */
export async function backfillHoldersMeta(
  nickname: string,
  friendCode: string
): Promise<{ success: boolean; updated: number }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return { success: false, updated: 0 };

  const { data, error } = await supabase
    .from('holders')
    .update({ nickname, friend_code: friendCode, updated_at: new Date().toISOString() })
    .eq('user_id', userData.user.id)
    .or('nickname.eq.,friend_code.eq.')
    .select('id');

  if (error) {
    console.error('Failed to backfill holders:', error);
    return { success: false, updated: 0 };
  }

  return { success: true, updated: data?.length || 0 };
}

// =============================================
// 社群貢獻明信片 (Contributions)
// =============================================

export interface Contribution {
  id: string;
  name: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  country_code: string | null;
  image_urls: string[];
  status: 'pending' | 'approved' | 'rejected';
  reject_reason: string | null;
  points_awarded: number;
  created_at: string;
  reviewed_at: string | null;
}

export interface LeaderboardEntry {
  user_id: string;
  nickname: string;
  contribution_count: number;
  total_points: number;
  last_contribution_at: string;
}

export async function fetchMyContributions(): Promise<Contribution[]> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return [];

  const { data, error } = await supabase
    .from('contributions')
    .select('*')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to fetch contributions:', error);
    return [];
  }
  return data as Contribution[];
}

export async function fetchContributionLeaderboard(): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase
    .from('contribution_leaderboard')
    .select('*')
    .order('total_points', { ascending: false })
    .order('contribution_count', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Failed to fetch leaderboard:', error);
    return [];
  }
  return data as LeaderboardEntry[];
}
