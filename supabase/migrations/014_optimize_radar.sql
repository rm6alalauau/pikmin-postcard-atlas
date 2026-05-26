-- ==========================================
-- Radar Performance Tuning (Revised)
-- 針對雷達附近明信片加入 LIMIT 限制
-- 防止都會區（如台南市中心或東京）一次回傳數千筆資料拖慢客戶端效能
-- ==========================================

DROP FUNCTION IF EXISTS nearby_postcards(double precision, double precision, integer);
DROP FUNCTION IF EXISTS nearby_postcards(double precision, double precision, integer, integer);

CREATE OR REPLACE FUNCTION nearby_postcards(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_m INTEGER DEFAULT 2000,
  max_limit INTEGER DEFAULT 300  -- 傳入 -1 代表不設限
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
BEGIN
  IF max_limit <= 0 THEN
    -- 不設限，回傳全部
    RETURN QUERY
    SELECT 
      p.guid, p.name, p.latitude AS lat, p.longitude AS lng, p.image_url, p.tags,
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
    GROUP BY p.guid, p.name, p.latitude, p.longitude, p.image_url, p.tags, p.location
    ORDER BY distance_m ASC;
  ELSE
    -- 設限，回傳最近的前 max_limit 筆
    RETURN QUERY
    SELECT 
      p.guid, p.name, p.latitude AS lat, p.longitude AS lng, p.image_url, p.tags,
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
    GROUP BY p.guid, p.name, p.latitude, p.longitude, p.image_url, p.tags, p.location
    ORDER BY distance_m ASC
    LIMIT max_limit;
  END IF;
END;
$$ LANGUAGE plpgsql SET search_path = public;
