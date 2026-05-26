-- ==========================================
-- 017: 新增 sub_region 欄位
-- 將子區域歸類直接存入資料庫，取代前端 bounding box 猜測
-- ==========================================

-- 1. 新增欄位
ALTER TABLE postcards ADD COLUMN IF NOT EXISTS sub_region TEXT;

-- 2. 建立索引 (country_code + sub_region 組合查詢)
CREATE INDEX IF NOT EXISTS idx_postcards_country_sub_region 
  ON postcards(country_code, sub_region);

-- 3. 分類函數：根據座標和國家代碼計算最近的子區域中心
-- 使用精確的地理中心而非 bounding box 中心
CREATE OR REPLACE FUNCTION classify_sub_region(
  p_country_code TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION
) RETURNS TEXT AS $$
DECLARE
  result TEXT;
  min_dist DOUBLE PRECISION := 999999999;
  cur_dist DOUBLE PRECISION;
  rec RECORD;
BEGIN
  -- 定義所有子區域的精確中心座標
  FOR rec IN (
    SELECT * FROM (VALUES
      -- ====== 台灣 ======
      ('TW', '基隆市', 25.1375, 121.750),
      ('TW', '台北市', 25.035, 121.535),
      ('TW', '新北市', 25.035, 121.645),
      ('TW', '桃園市', 24.890, 121.250),
      ('TW', '新竹市', 24.785, 120.945),
      ('TW', '新竹縣', 24.700, 121.100),
      ('TW', '苗栗縣', 24.485, 120.890),
      ('TW', '台中市', 24.240, 120.870),
      ('TW', '彰化縣', 23.975, 120.465),
      ('TW', '南投縣', 23.795, 120.895),
      ('TW', '雲林縣', 23.655, 120.420),
      ('TW', '嘉義市', 23.470, 120.435),
      ('TW', '嘉義縣', 23.425, 120.500),
      ('TW', '台南市', 23.140, 120.360),
      ('TW', '高雄市', 22.680, 120.335),
      ('TW', '屏東縣', 22.550, 120.520),
      ('TW', '宜蘭縣', 24.565, 121.650),
      ('TW', '花蓮縣', 23.830, 121.435),
      ('TW', '台東縣', 22.885, 121.125),
      ('TW', '澎湖縣', 23.490, 119.515),
      ('TW', '金門縣', 24.455, 118.350),
      ('TW', '連江縣', 26.080, 119.965),
      -- ====== 日本 ======
      ('JP', '北海道', 43.06, 141.35),
      ('JP', '青森県', 40.82, 140.74),
      ('JP', '岩手県', 39.70, 141.15),
      ('JP', '宮城県', 38.27, 140.87),
      ('JP', '秋田県', 39.72, 140.10),
      ('JP', '山形県', 38.24, 140.34),
      ('JP', '福島県', 37.75, 140.47),
      ('JP', '茨城県', 36.34, 140.45),
      ('JP', '栃木県', 36.57, 139.88),
      ('JP', '群馬県', 36.39, 139.06),
      ('JP', '埼玉県', 35.86, 139.65),
      ('JP', '千葉県', 35.61, 140.12),
      ('JP', '東京都', 35.68, 139.69),
      ('JP', '神奈川県', 35.45, 139.64),
      ('JP', '新潟県', 37.90, 139.02),
      ('JP', '富山県', 36.70, 137.21),
      ('JP', '石川県', 36.59, 136.63),
      ('JP', '福井県', 35.85, 136.22),
      ('JP', '山梨県', 35.66, 138.57),
      ('JP', '長野県', 36.23, 138.18),
      ('JP', '岐阜県', 35.39, 136.72),
      ('JP', '静岡県', 34.98, 138.38),
      ('JP', '愛知県', 35.18, 136.91),
      ('JP', '三重県', 34.73, 136.51),
      ('JP', '滋賀県', 35.00, 136.11),
      ('JP', '京都府', 35.02, 135.76),
      ('JP', '大阪府', 34.69, 135.52),
      ('JP', '兵庫県', 34.69, 135.18),
      ('JP', '奈良県', 34.69, 135.83),
      ('JP', '和歌山県', 34.23, 135.17),
      ('JP', '鳥取県', 35.50, 134.24),
      ('JP', '島根県', 35.47, 133.05),
      ('JP', '岡山県', 34.66, 133.93),
      ('JP', '広島県', 34.40, 132.46),
      ('JP', '山口県', 34.19, 131.47),
      ('JP', '徳島県', 34.07, 134.56),
      ('JP', '香川県', 34.34, 134.04),
      ('JP', '愛媛県', 33.84, 132.77),
      ('JP', '高知県', 33.56, 133.53),
      ('JP', '福岡県', 33.61, 130.42),
      ('JP', '佐賀県', 33.25, 130.30),
      ('JP', '長崎県', 32.74, 129.87),
      ('JP', '熊本県', 32.79, 130.74),
      ('JP', '大分県', 33.24, 131.61),
      ('JP', '宮崎県', 31.91, 131.42),
      ('JP', '鹿児島県', 31.56, 130.56),
      ('JP', '沖縄県', 26.34, 127.80),
      -- ====== 香港 ======
      ('HK', '香港島', 22.25, 114.185),
      ('HK', '九龍', 22.325, 114.175),
      ('HK', '新界', 22.38, 114.15),
      ('HK', '澳門', 22.175, 113.56),
      -- ====== 韓國 ======
      ('KR', '서울특별시', 37.566, 126.978),
      ('KR', '부산광역시', 35.180, 129.076),
      ('KR', '대구광역시', 35.872, 128.602),
      ('KR', '인천광역시', 37.456, 126.705),
      ('KR', '광주광역시', 35.160, 126.852),
      ('KR', '대전광역시', 36.351, 127.385),
      ('KR', '울산광역시', 35.540, 129.311),
      ('KR', '세종특별자치시', 36.480, 127.000),
      ('KR', '경기도', 37.275, 127.009),
      ('KR', '강원특별자치도', 37.886, 128.163),
      ('KR', '충청북도', 36.636, 127.930),
      ('KR', '충청남도', 36.559, 126.800),
      ('KR', '전북특별자치도', 35.716, 127.153),
      ('KR', '전라남도', 34.816, 126.463),
      ('KR', '경상북도', 36.248, 128.870),
      ('KR', '경상남도', 35.460, 128.213),
      ('KR', '제주특별자치도', 33.364, 126.543),
      -- ====== 馬來西亞 ======
      ('MY', 'Kuala Lumpur', 3.139, 101.687),
      ('MY', 'Selangor', 3.200, 101.500),
      ('MY', 'Putrajaya', 2.930, 101.696),
      ('MY', 'Johor', 1.800, 103.400),
      ('MY', 'Penang', 5.354, 100.363),
      ('MY', 'Perak', 4.590, 101.090),
      ('MY', 'Melaka', 2.190, 102.250),
      ('MY', 'Negeri Sembilan', 2.730, 102.050),
      ('MY', 'Pahang', 3.810, 103.330),
      ('MY', 'Kedah', 6.120, 100.370),
      ('MY', 'Kelantan', 5.310, 102.140),
      ('MY', 'Terengganu', 5.310, 103.130),
      ('MY', 'Perlis', 6.440, 100.200),
      ('MY', 'Sabah', 5.980, 116.070),
      ('MY', 'Sarawak', 2.500, 111.500),
      ('MY', 'Labuan', 5.280, 115.240),
      -- ====== 新加坡 ======
      ('SG', 'Central', 1.30, 103.84),
      ('SG', 'East', 1.35, 103.97),
      ('SG', 'North', 1.44, 103.80),
      ('SG', 'North-East', 1.38, 103.89),
      ('SG', 'West', 1.34, 103.69),
      -- ====== 泰國 ======
      ('TH', 'กรุงเทพมหานคร', 13.756, 100.502),
      ('TH', 'ภาคกลาง', 15.000, 100.250),
      ('TH', 'ภาคเหนือ', 18.500, 99.400),
      ('TH', 'ภาคตะวันออกเฉียงเหนือ', 16.250, 103.600),
      ('TH', 'ภาคตะวันออก', 13.250, 101.850),
      ('TH', 'ภาคตะวันตก', 14.750, 99.000),
      ('TH', 'ภาคใต้', 8.750, 100.250),
      -- ====== 越南 ======
      ('VN', 'Hà Nội', 21.028, 105.854),
      ('VN', 'Miền Bắc', 21.000, 105.500),
      ('VN', 'Miền Trung', 16.047, 108.200),
      ('VN', 'Tây Nguyên', 13.250, 108.100),
      ('VN', 'Thành phố Hồ Chí Minh', 10.823, 106.630),
      ('VN', 'Miền Nam', 10.200, 106.000),
      -- ====== 埃及 ======
      ('EG', 'القاهرة الكبرى', 30.044, 31.236),
      ('EG', 'الدلتا', 30.975, 31.050),
      ('EG', 'الإسكندرية', 31.200, 29.919),
      ('EG', 'صعيد مصر', 26.875, 31.750),
      ('EG', 'قناة السويس', 30.575, 32.375),
      ('EG', 'سيناء', 29.500, 33.600),
      ('EG', 'الصحراء الغربية', 26.750, 27.750)
    ) AS t(cc, sr_name, clat, clng)
    WHERE t.cc = p_country_code
  )
  LOOP
    -- 用歐式距離的平方 (夠快且足夠精準)
    cur_dist := (p_lat - rec.clat)^2 + (p_lng - rec.clng)^2;
    IF cur_dist < min_dist THEN
      min_dist := cur_dist;
      result := rec.sr_name;
    END IF;
  END LOOP;

  RETURN result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 4. 批次填入所有現有明信片的 sub_region
-- 使用分批 UPDATE 避免長時間鎖表
DO $$
DECLARE
  batch_size INT := 50000;
  affected INT;
BEGIN
  LOOP
    WITH batch AS (
      SELECT ctid
      FROM postcards
      WHERE sub_region IS NULL
        AND country_code IS NOT NULL
      LIMIT batch_size
    )
    UPDATE postcards p
    SET sub_region = classify_sub_region(p.country_code, p.latitude, p.longitude)
    FROM batch
    WHERE p.ctid = batch.ctid;
    
    GET DIAGNOSTICS affected = ROW_COUNT;
    RAISE NOTICE 'Updated % rows', affected;
    EXIT WHEN affected = 0;
    PERFORM pg_sleep(0.5); -- 稍微等待避免鎖表
  END LOOP;
END $$;

-- 5. 更新 get_random_postcards：支援 p_sub_region 參數
DROP FUNCTION IF EXISTS get_random_postcards(int, text, double precision, double precision, double precision, double precision);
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
    tags text[]
) AS $$
BEGIN
    -- 1. 子區域模式：直接用 sub_region 欄位查詢（最精準、最快速）
    IF p_sub_region IS NOT NULL THEN
        RETURN QUERY
        WITH fast_pool AS (
            SELECT 
                pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags
            FROM 
                postcards AS pc
            WHERE 
                pc.country_code = p_country_code
                AND pc.sub_region = p_sub_region
                AND (p_tag IS NULL OR p_tag = ANY(pc.tags))
            LIMIT 3000
        )
        SELECT * FROM fast_pool
        ORDER BY RANDOM()
        LIMIT p_limit;
        
        RETURN;
    END IF;

    -- 2. 全國模式（無邊界）：SYSTEM 抽樣
    IF p_min_lat IS NULL THEN
        RETURN QUERY
        SELECT 
            pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags
        FROM 
            postcards AS pc TABLESAMPLE SYSTEM(2)
        WHERE 
            (p_country_code IS NULL OR pc.country_code = p_country_code)
            AND (p_tag IS NULL OR p_tag = ANY(pc.tags))
        ORDER BY RANDOM()
        LIMIT p_limit;
        
        RETURN;
    END IF;

    -- 3. Bounding box 模式 (向下相容)
    RETURN QUERY
    WITH fast_pool AS (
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
        LIMIT 3000
    )
    SELECT * FROM fast_pool
    ORDER BY RANDOM()
    LIMIT p_limit;

END;
$$ LANGUAGE plpgsql SET search_path = public;

-- 6. 同樣更新 get_trending_postcards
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
    holder_count bigint,
    recent_holder_count bigint,
    wishlist_count bigint
) AS $$
BEGIN
    RETURN QUERY
    WITH filtered AS (
        SELECT pc.guid, pc.name, pc.latitude, pc.longitude, pc.image_url, pc.tags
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
        f.guid, f.name, f.latitude, f.longitude, f.image_url, f.tags,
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
