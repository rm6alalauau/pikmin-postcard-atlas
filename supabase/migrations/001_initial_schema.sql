-- =============================================
-- Pikmin Postcard Hub - Database Schema
-- Run this in Supabase SQL Editor
-- =============================================

-- 1. 啟用 PostGIS 擴充
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

-- 2. postcards 明信片表（靜態資料，由管理者匯入）
CREATE TABLE IF NOT EXISTS public.postcards (
  guid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(POINT, 4326),
  image_url TEXT,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. 地理位置索引（加速距離查詢）
CREATE INDEX IF NOT EXISTS idx_postcards_location 
  ON public.postcards USING GIST (location);

-- 4. 自動從 lat/lng 產生 geography 欄位的觸發器
CREATE OR REPLACE FUNCTION update_postcard_location()
RETURNS TRIGGER AS $$
BEGIN
  NEW.location := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trigger_update_postcard_location
  BEFORE INSERT OR UPDATE OF lat, lng ON public.postcards
  FOR EACH ROW
  EXECUTE FUNCTION update_postcard_location();

-- 5. holders 持有者表（動態資料）
CREATE TABLE IF NOT EXISTS public.holders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  postcard_guid TEXT NOT NULL REFERENCES public.postcards(guid) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL DEFAULT '',
  friend_code TEXT NOT NULL DEFAULT '',
  note TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_holders_postcard ON public.holders(postcard_guid);
CREATE INDEX IF NOT EXISTS idx_holders_user ON public.holders(user_id);

-- 6. 自動更新 updated_at 欄位
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trigger_holders_updated_at
  BEFORE UPDATE ON public.holders
  FOR EACH ROW
  EXECUTE FUNCTION update_modified_column();

-- 7. 距離查詢函數（核心功能）
CREATE OR REPLACE FUNCTION nearby_postcards(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_m INTEGER DEFAULT 2000
)
RETURNS TABLE (
  guid TEXT,
  name TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  image_url TEXT,
  tags TEXT[],
  distance_m DOUBLE PRECISION,
  holder_count BIGINT
) AS $$
  SELECT 
    p.guid, p.name, p.lat, p.lng, p.image_url, p.tags,
    ST_Distance(
      p.location, 
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography
    ) AS distance_m,
    COUNT(h.id) FILTER (WHERE h.is_active = TRUE) AS holder_count
  FROM public.postcards p
  LEFT JOIN public.holders h ON h.postcard_guid = p.guid
  WHERE ST_DWithin(
    p.location, 
    ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography, 
    radius_m
  )
  GROUP BY p.guid, p.name, p.lat, p.lng, p.image_url, p.tags, p.location
  ORDER BY distance_m;
$$ LANGUAGE SQL STABLE;

-- 8. Row Level Security (RLS) 政策
ALTER TABLE public.postcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holders ENABLE ROW LEVEL SECURITY;

-- 明信片：所有人可讀
CREATE POLICY "postcards_select" ON public.postcards
  FOR SELECT TO anon, authenticated
  USING (true);

-- 持有者：所有人可讀已啟用的，但超過 3 個月未更新的自動隱藏
CREATE POLICY "holders_select" ON public.holders
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true 
    AND updated_at > NOW() - INTERVAL '3 months'
  );

-- 持有者：僅本人可新增
CREATE POLICY "holders_insert" ON public.holders
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 持有者：僅本人可修改
CREATE POLICY "holders_update" ON public.holders
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

-- 持有者：僅本人可刪除
CREATE POLICY "holders_delete" ON public.holders
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
