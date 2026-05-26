-- ==========================================
-- 018: 讓 RPC 回傳 sub_region 欄位
-- 前端直接用 DB 的分類結果顯示，不再重新計算
-- ==========================================

DROP FUNCTION IF EXISTS get_random_postcards(int, text, double precision, double precision, double precision, double precision, text);
DROP FUNCTION IF EXISTS get_random_postcards(int, text, double precision, double precision, double precision, double precision, text, text);

CREATE OR REPLACE FUNCTION get_random_postcards(
    p_limit int,
    p_tag text DEFAULT NULL,
    p_min_lat double precision DEFAULT NULL,
    p_max_lat double precision DEFAULT NULL,
    p_min_lng double precision DEFAULT NULL,
    p_max_lng double precision DEFAULT NULL,
    p_country_code text DEFAULT NULL,
    p_sub_region text DEFAULT NULL
)
RETURNS TABLE (
    guid text,
    name text,
    latitude double precision,
    longitude double precision,
    image_url text,
    tags text[],
    sub_region text
) AS $$
BEGIN
    IF p_sub_region IS NOT NULL THEN
        RETURN QUERY
        WITH fast_pool AS (
            SELECT pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags, pc.sub_region
            FROM postcards AS pc
            WHERE pc.country_code = p_country_code
              AND pc.sub_region = p_sub_region
              AND (p_tag IS NULL OR p_tag = ANY(pc.tags))
            LIMIT 3000
        )
        SELECT * FROM fast_pool ORDER BY RANDOM() LIMIT p_limit;
        RETURN;
    END IF;

    IF p_min_lat IS NULL THEN
        RETURN QUERY
        SELECT pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags, pc.sub_region
        FROM postcards AS pc TABLESAMPLE SYSTEM(2)
        WHERE (p_country_code IS NULL OR pc.country_code = p_country_code)
          AND (p_tag IS NULL OR p_tag = ANY(pc.tags))
        ORDER BY RANDOM() LIMIT p_limit;
        RETURN;
    END IF;

    RETURN QUERY
    WITH fast_pool AS (
        SELECT pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags, pc.sub_region
        FROM postcards AS pc
        WHERE (p_country_code IS NULL OR pc.country_code = p_country_code)
          AND (p_tag IS NULL OR p_tag = ANY(pc.tags))
          AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
          AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
          AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
          AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
        LIMIT 3000
    )
    SELECT * FROM fast_pool ORDER BY RANDOM() LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- 同樣更新 trending
DROP FUNCTION IF EXISTS get_trending_postcards(int, double precision, double precision, double precision, double precision, text);
DROP FUNCTION IF EXISTS get_trending_postcards(int, double precision, double precision, double precision, double precision, text, text);

CREATE OR REPLACE FUNCTION get_trending_postcards(
    p_limit int DEFAULT 50,
    p_min_lat double precision DEFAULT NULL,
    p_max_lat double precision DEFAULT NULL,
    p_min_lng double precision DEFAULT NULL,
    p_max_lng double precision DEFAULT NULL,
    p_country_code text DEFAULT NULL,
    p_sub_region text DEFAULT NULL
)
RETURNS TABLE (
    guid text,
    name text,
    latitude double precision,
    longitude double precision,
    image_url text,
    tags text[],
    sub_region text,
    holder_count bigint,
    recent_holder_count bigint,
    wishlist_count bigint
) AS $$
BEGIN
    RETURN QUERY
    WITH filtered AS (
        SELECT pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags, pc.sub_region
        FROM postcards pc
        WHERE (p_country_code IS NULL OR pc.country_code = p_country_code)
          AND (p_sub_region IS NULL OR pc.sub_region = p_sub_region)
          AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
          AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
          AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
          AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
        LIMIT 50000
    ),
    holder_agg AS (
        SELECT h.postcard_guid,
               COUNT(*)::bigint AS total_holders,
               COUNT(*) FILTER (WHERE h.created_at >= NOW() - INTERVAL '7 days')::bigint AS recent_holders
        FROM holders h
        WHERE h.postcard_guid IN (SELECT guid FROM filtered)
        GROUP BY h.postcard_guid
    ),
    wish_agg AS (
        SELECT w.postcard_guid,
               COUNT(*)::bigint AS wish_count
        FROM wishlists w
        WHERE w.postcard_guid IN (SELECT guid FROM filtered)
        GROUP BY w.postcard_guid
    )
    SELECT
        f.guid, f.name, f.latitude, f.longitude, f.image_url, f.tags, f.sub_region,
        COALESCE(ha.total_holders, 0)::bigint,
        COALESCE(ha.recent_holders, 0)::bigint,
        COALESCE(wa.wish_count, 0)::bigint
    FROM filtered f
    LEFT JOIN holder_agg ha ON ha.postcard_guid = f.guid
    LEFT JOIN wish_agg wa ON wa.postcard_guid = f.guid
    WHERE COALESCE(ha.total_holders, 0) > 0
       OR COALESCE(wa.wish_count, 0) > 0
    ORDER BY
        COALESCE(ha.recent_holders, 0) DESC,
        COALESCE(wa.wish_count, 0) DESC,
        COALESCE(ha.total_holders, 0) DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
