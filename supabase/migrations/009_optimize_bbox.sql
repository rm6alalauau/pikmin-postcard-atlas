-- ==========================================
-- 【極致最佳化】小選區 / 大都會區的混合取樣 (Hybrid Random Sampling)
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
DECLARE
    sample_guids text[];
BEGIN
    -- 1. 全國模式（沒有邊界、沒有標籤）：全圖直接 2% 取樣，速度最快
    IF p_min_lat IS NULL AND p_tag IS NULL THEN
        RETURN QUERY
        SELECT 
            pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags
        FROM 
            postcards AS pc TABLESAMPLE SYSTEM(2)
        WHERE 
            (p_country_code IS NULL OR pc.country_code = p_country_code)
        ORDER BY RANDOM()
        LIMIT p_limit;
        RETURN;
    END IF;

    -- 2. 縣市模式：先嘗試在全庫 20% 的磁碟頁塊中快速掃描
    -- 這招對於大型選區（例如：東京有 15 萬張明信片）極度有效，不用全部重排
    SELECT array_agg(sub.guid) INTO sample_guids FROM (
        SELECT pc.guid 
        FROM postcards AS pc TABLESAMPLE SYSTEM(20)
        WHERE 
            (p_country_code IS NULL OR pc.country_code = p_country_code)
            AND (p_tag IS NULL OR p_tag = ANY(pc.tags))
            AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
            AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
            AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
            AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
        ORDER BY RANDOM() 
        LIMIT p_limit
    ) AS sub;

    -- 如果在 20% 的快速掃描中就找齊了 50 張！代表這是大都會，直接撈這 50 張回傳。
    IF coalesce(array_length(sample_guids, 1), 0) >= p_limit THEN
        RETURN QUERY 
        SELECT pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags
        FROM postcards AS pc 
        WHERE pc.guid = ANY(sample_guids)
        ORDER BY RANDOM();  -- 確保就算剛剛是同個頁塊，也是亂數出的
        RETURN;
    END IF;

    -- 3. 農村/冷門標籤模式：如果在 20% 取樣中找不齊，代表符合條件的明信片不到幾百張。
    -- 既然只有區區幾百張，做全表過濾+排序就只是一瞬間的事，絕對不會超時（Timeout）。
    RETURN QUERY
    SELECT 
        pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags
    FROM 
        postcards AS pc
    WHERE 
        (p_country_code IS NULL OR pc.country_code = p_country_code)
        AND (p_tag IS NULL OR p_tag = ANY(pc.tags))
        AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
        AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
        AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
        AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
    ORDER BY RANDOM()
    LIMIT p_limit;

END;
$$ LANGUAGE plpgsql SET search_path = public;
