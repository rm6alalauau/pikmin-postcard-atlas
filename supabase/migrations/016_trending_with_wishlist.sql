-- ==========================================
-- 更新 trending RPC：加入願望清單人數作為排序因子
-- 最佳化：使用 CTE 預先計算數量，避免對千萬筆 postcards 做 LEFT JOIN 導致 Timeout
-- 加入 SECURITY DEFINER 確保呼叫時不受 RLS 阻擋
-- ==========================================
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
    recent_holder_count bigint,
    wishlist_count bigint
) AS $$
BEGIN
    RETURN QUERY
    WITH h_counts AS (
        SELECT 
            postcard_guid, 
            COUNT(DISTINCT user_id) as holder_count,
            COUNT(DISTINCT user_id) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') as recent_holder_count
        FROM holders
        WHERE is_active = true
        GROUP BY postcard_guid
    ),
    w_counts AS (
        SELECT 
            postcard_guid,
            COUNT(*) as wishlist_count
        FROM wishlists
        WHERE is_public = true
        GROUP BY postcard_guid
    )
    SELECT 
        pc.guid,
        pc.name,
        pc.latitude,
        pc.longitude,
        pc.image_url,
        pc.tags,
        COALESCE(h.holder_count, 0) AS holder_count,
        COALESCE(h.recent_holder_count, 0) AS recent_holder_count,
        COALESCE(w.wishlist_count, 0) AS wishlist_count
    FROM 
        (
            SELECT postcard_guid FROM h_counts
            UNION
            SELECT postcard_guid FROM w_counts
        ) active_guids
    JOIN postcards pc ON active_guids.postcard_guid = pc.guid
    LEFT JOIN h_counts h ON pc.guid = h.postcard_guid
    LEFT JOIN w_counts w ON pc.guid = w.postcard_guid
    WHERE 
        (p_country_code IS NULL OR pc.country_code = p_country_code)
        AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
        AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
        AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
        AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
    ORDER BY 
        recent_holder_count DESC,
        wishlist_count DESC,
        holder_count DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public;
