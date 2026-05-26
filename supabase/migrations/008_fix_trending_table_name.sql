-- ==========================================
-- 【修正】trending RPC：表名 postcard_holders → holders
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
        COUNT(h.user_id) AS holder_count,
        COUNT(h.user_id) FILTER (WHERE h.created_at >= NOW() - INTERVAL '7 days') AS recent_holder_count
    FROM 
        postcards AS pc
    JOIN 
        holders AS h ON pc.guid = h.postcard_guid
    WHERE 
        h.is_active = true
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
