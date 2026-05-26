-- 建立針對 (國家, 緯度, 經度) 的複合式索引 (Composite Index)
-- 讓退回全表查詢時的 WHERE 能夠瞬間完成
CREATE INDEX IF NOT EXISTS idx_postcards_country_lat_lng 
ON postcards (country_code, latitude, longitude);
