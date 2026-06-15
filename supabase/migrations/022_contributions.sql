-- ==========================================
-- Migration: 022_contributions.sql
-- 社群貢獻明信片系統
-- ==========================================

-- 1. 貢獻資料表
CREATE TABLE IF NOT EXISTS public.contributions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,

  -- 提交者資訊
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- 明信片資訊
  name TEXT NOT NULL,                              -- 地標名稱
  description TEXT DEFAULT '',                     -- 附加說明（如地址等）
  latitude DOUBLE PRECISION DEFAULT NULL,          -- 經緯度（可選）
  longitude DOUBLE PRECISION DEFAULT NULL,
  country_code TEXT DEFAULT NULL,                  -- 國家代碼

  -- 圖片（支援多張，存放 Discord CDN URL）
  image_urls TEXT[] DEFAULT '{}',                  -- 最多 5 張截圖

  -- 審核狀態
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reject_reason TEXT DEFAULT NULL,                 -- 拒絕原因

  -- 積分（審核通過後由 trigger 自動寫入）
  points_awarded INTEGER DEFAULT 0,

  -- 時間戳
  created_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ DEFAULT NULL,
  reviewed_by UUID DEFAULT NULL                    -- 審核者（預留）
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_contributions_user ON public.contributions(user_id);
CREATE INDEX IF NOT EXISTS idx_contributions_status ON public.contributions(status);
CREATE INDEX IF NOT EXISTS idx_contributions_created ON public.contributions(created_at DESC);

-- ==========================================
-- RLS
-- ==========================================
ALTER TABLE public.contributions ENABLE ROW LEVEL SECURITY;

-- 所有人可讀已通過的貢獻
CREATE POLICY "contributions_select_approved" ON public.contributions
  FOR SELECT TO anon, authenticated
  USING (status = 'approved');

-- 本人可讀自己所有狀態的貢獻
CREATE POLICY "contributions_select_own" ON public.contributions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 僅登入者可新增，且只能新增自己的
CREATE POLICY "contributions_insert" ON public.contributions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ==========================================
-- GRANT（符合 Supabase 2026/10 新規範）
-- ==========================================
GRANT SELECT ON public.contributions TO anon;
GRANT SELECT, INSERT ON public.contributions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contributions TO service_role;

-- ==========================================
-- 2. 審核通過時自動計算積分的 Trigger
-- ==========================================
CREATE OR REPLACE FUNCTION fn_award_contribution_points()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    -- 有座標：5 分，無座標：3 分
    IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
      NEW.points_awarded := 5;
    ELSE
      NEW.points_awarded := 3;
    END IF;
    NEW.reviewed_at := NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_contribution_points
  BEFORE UPDATE OF status ON public.contributions
  FOR EACH ROW
  EXECUTE FUNCTION fn_award_contribution_points();

-- ==========================================
-- 3. 貢獻排行榜 View
-- 只計算 status = 'approved' 的貢獻
-- 暱稱取自 holders 表中該使用者最新的 nickname，
-- 若無則取使用者自行設定的暱稱，最後 fallback 到「匿名貢獻者」
-- ⚠️ 不使用 Google OAuth 的 name 以避免洩露真實姓名
-- ==========================================
CREATE OR REPLACE VIEW public.contribution_leaderboard AS
SELECT
  c.user_id,
  COALESCE(
    NULLIF((SELECT h.nickname FROM public.holders h WHERE h.user_id = c.user_id AND h.nickname != '' ORDER BY h.updated_at DESC LIMIT 1), ''),
    NULLIF((SELECT raw_user_meta_data->>'nickname' FROM auth.users WHERE id = c.user_id), ''),
    '匿名貢獻者'
  ) AS nickname,
  COUNT(*) AS contribution_count,
  SUM(c.points_awarded) AS total_points,
  MAX(c.created_at) AS last_contribution_at
FROM public.contributions c
WHERE c.status = 'approved'
GROUP BY c.user_id
ORDER BY total_points DESC, contribution_count DESC;

-- GRANT for the view
GRANT SELECT ON public.contribution_leaderboard TO anon, authenticated, service_role;
