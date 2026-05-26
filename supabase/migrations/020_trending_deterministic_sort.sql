-- ==========================================
-- 020: Fix trending RPC non-deterministic sort
-- Add deterministic tie-breaker to ORDER BY clause
-- to prevent "random" jumping of equally-ranked postcards.
-- ==========================================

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
    out_guid text,
    out_name text,
    out_latitude double precision,
    out_longitude double precision,
    out_image_url text,
    out_tags text[],
    out_sub_region text,
    out_holder_count bigint,
    out_recent_holder_count bigint,
    out_wishlist_count bigint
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
        WHERE h.postcard_guid IN (SELECT f.guid FROM filtered f)
          AND h.is_active = true
        GROUP BY h.postcard_guid
    ),
    wish_agg AS (
        SELECT w.postcard_guid,
               COUNT(*)::bigint AS wish_count
        FROM wishlists w
        WHERE w.postcard_guid IN (SELECT f.guid FROM filtered f)
          AND w.is_public = true
        GROUP BY w.postcard_guid
    )
    SELECT
        f.guid,
        f.name,
        f.latitude,
        f.longitude,
        f.image_url,
        f.tags,
        f.sub_region,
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
        COALESCE(ha.total_holders, 0) DESC,
        f.guid ASC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
