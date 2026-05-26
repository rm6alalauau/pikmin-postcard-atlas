-- ==========================================
-- 【最終修正】所有 RPC 函數
-- 使用 TABLESAMPLE SYSTEM（頁面級抽樣）取代 BERNOULLI（行級抽樣）
-- SYSTEM 只讀取 ~1% 的磁碟頁面，速度極快
-- 同時修正 search_path 安全警告
-- ==========================================

-- 0. 確保 country_code 有索引
CREATE INDEX IF NOT EXISTS idx_postcards_country_code ON postcards (country_code);

-- ==========================================
-- 1. get_random_postcards
-- ==========================================
DROP FUNCTION IF EXISTS get_random_postcards(int, text, double precision, double precision, double precision, double precision);
DROP FUNCTION IF EXISTS get_random_postcards(int, text, double precision, double precision, double precision, double precision, text);

CREATE OR REPLACE FUNCTION get_random_postcards(
    p_limit int,
    p_tag text DEFAULT NULL,
    p_min_lat double precision DEFAULT NULL,
    p_max_lat double precision DEFAULT NULL,
    p_min_lng double precision DEFAULT NULL,
    p_max_lng double precision DEFAULT NULL,
    p_country_code text DEFAULT NULL
)
RETURNS TABLE (
    guid text,
    name text,
    latitude double precision,
    longitude double precision,
    image_url text,
    tags text[]
) AS $$
BEGIN
    -- 情境 A：只有 country_code，沒有 tag 也沒有 bbox
    -- 資料量可能高達數十萬筆，用 TABLESAMPLE SYSTEM 頁面級抽樣
    -- SYSTEM 比 BERNOULLI 快非常多（只讀磁碟頁面的 2%）
    IF p_tag IS NULL AND p_min_lat IS NULL AND p_max_lat IS NULL THEN
        RETURN QUERY
        SELECT 
            pc.guid,
            pc.name,
            pc.latitude,
            pc.longitude,
            pc.image_url,
            pc.tags
        FROM 
            postcards AS pc TABLESAMPLE SYSTEM(2)
        WHERE 
            (p_country_code IS NULL OR pc.country_code = p_country_code)
        LIMIT p_limit;
    ELSE
        -- 情境 B：有 tag 或有 bbox，資料量已經很小
        RETURN QUERY
        SELECT 
            pc.guid,
            pc.name,
            pc.latitude,
            pc.longitude,
            pc.image_url,
            pc.tags
        FROM 
            postcards AS pc
        WHERE 
            (p_tag IS NULL OR p_tag = ANY(pc.tags))
            AND (p_country_code IS NULL OR pc.country_code = p_country_code)
            AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
            AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
            AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
            AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
        ORDER BY 
            RANDOM()
        LIMIT p_limit;
    END IF;
END;
$$ LANGUAGE plpgsql
SET search_path = public;

-- ==========================================
-- 2. get_trending_postcards
-- ==========================================
DROP FUNCTION IF EXISTS get_trending_postcards(int);
DROP FUNCTION IF EXISTS get_trending_postcards(int, double precision, double precision, double precision, double precision, text);

CREATE OR REPLACE FUNCTION get_trending_postcards(
    p_limit int,
    p_min_lat double precision DEFAULT NULL,
    p_max_lat double precision DEFAULT NULL,
    p_min_lng double precision DEFAULT NULL,
    p_max_lng double precision DEFAULT NULL,
    p_country_code text DEFAULT NULL
)
RETURNS TABLE (
    guid text,
    name text,
    latitude double precision,
    longitude double precision,
    image_url text,
    tags text[],
    holder_count bigint,
    recent_holder_count bigint
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pc.guid,
        pc.name,
        pc.latitude,
        pc.longitude,
        pc.image_url,
        pc.tags,
        COUNT(ph.user_id) AS holder_count,
        COUNT(ph.user_id) FILTER (WHERE ph.created_at >= NOW() - INTERVAL '7 days') AS recent_holder_count
    FROM 
        postcards AS pc
    JOIN 
        postcard_holders AS ph ON pc.guid = ph.postcard_guid
    WHERE 
        ph.is_active = true
        AND (p_country_code IS NULL OR pc.country_code = p_country_code)
        AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
        AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
        AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
        AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
    GROUP BY 
        pc.guid
    ORDER BY 
        recent_holder_count DESC,
        holder_count DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql
SET search_path = public;
