-- ==========================================
-- Update Random Postcards RPC
-- ==========================================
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
    RETURN QUERY
    SELECT 
        p.guid,
        p.name,
        p.latitude,
        p.longitude,
        p.image_url,
        p.tags
    FROM 
        postcards p
    WHERE 
        (p_tag IS NULL OR p_tag = ANY(p.tags))
        AND (p_country_code IS NULL OR p.country_code = p_country_code)
        AND (p_min_lat IS NULL OR p.latitude >= p_min_lat)
        AND (p_max_lat IS NULL OR p.latitude <= p_max_lat)
        AND (p_min_lng IS NULL OR p.longitude >= p_min_lng)
        AND (p_max_lng IS NULL OR p.longitude <= p_max_lng)
    ORDER BY 
        RANDOM()
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- Update Trending Postcards RPC
-- ==========================================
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
        p.guid,
        p.name,
        p.latitude,
        p.longitude,
        p.image_url,
        p.tags,
        COUNT(ph.user_id) AS holder_count,
        COUNT(ph.user_id) FILTER (WHERE ph.created_at >= NOW() - INTERVAL '7 days') AS recent_holder_count
    FROM 
        postcards p
    JOIN 
        postcard_holders ph ON p.guid = ph.postcard_guid
    WHERE 
        ph.is_active = true
        AND (p_country_code IS NULL OR p.country_code = p_country_code)
        AND (p_min_lat IS NULL OR p.latitude >= p_min_lat)
        AND (p_max_lat IS NULL OR p.latitude <= p_max_lat)
        AND (p_min_lng IS NULL OR p.longitude >= p_min_lng)
        AND (p_max_lng IS NULL OR p.longitude <= p_max_lng)
    GROUP BY 
        p.guid
    ORDER BY 
        recent_holder_count DESC,
        holder_count DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;
