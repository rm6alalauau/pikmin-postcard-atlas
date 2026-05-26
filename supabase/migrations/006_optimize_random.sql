-- ==========================================
-- Optimize Random Postcards RPC (Fix Timeout)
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
    -- 當沒有使用任何標籤或較小範圍的經緯度過濾時（例如：選取整個日本或台灣），資料量高達數十萬筆，
    -- 直接 ORDER BY RANDOM() 會引發 8 秒以上的 Timeout。
    -- 因此，此情境下使用 TABLESAMPLE BERNOULLI (5) 隨機抽樣 5% 的全表資料，再做隨機排序。
    IF p_tag IS NULL AND p_min_lat IS NULL THEN
        RETURN QUERY
        SELECT 
            p.guid,
            p.name,
            p.latitude,
            p.longitude,
            p.image_url,
            p.tags
        FROM 
            postcards TABLESAMPLE BERNOULLI (5) p
        WHERE 
            (p_country_code IS NULL OR p.country_code = p_country_code)
        ORDER BY 
            RANDOM()
        LIMIT p_limit;
    ELSE
        -- 若有選擇子區域或標籤，代表母體資料量已經很小，此時使用 TABLESAMPLE 可能會導致回傳空白（抽不到）。
        -- 因此退回到一般的全表掃描 + 條件過濾 + 隨機排序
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
    END IF;
END;
$$ LANGUAGE plpgsql;
