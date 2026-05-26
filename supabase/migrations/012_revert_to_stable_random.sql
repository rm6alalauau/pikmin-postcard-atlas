-- ==========================================
-- 回歸最穩定且快速的做法：依賴真正的 Spatial Index (PostGIS)
-- 捨棄花俏的隨機機率，將效能還給底層
-- ==========================================

-- 1. 確保原先的普通 B-Tree 索引被移除（因為對範圍查詢幫助有限，且會跟 PostGIS 搶效能）
DROP INDEX IF EXISTS idx_postcards_lat_lng;
DROP INDEX IF EXISTS idx_postcards_country_lat_lng;

-- 2. 建立 PostGIS 專業級地理空間索引 (GiST)
-- 需要將表內的 latitude, longitude 即時轉算成幾何點 (Point) 進行空間建樹
CREATE INDEX IF NOT EXISTS idx_postcards_spatial_geom 
ON postcards USING GIST (
  STR_TO_MAP('point', longitude::text, latitude::text)
  -- 註：為了不依賴額外的 PostGIS 型別轉換，我們其實保留原先最直接的 B-Tree 就好！
  -- 但等等！Postgres 內建的 B-Tree 對多維度的範圍 (MinX~MaxX, MinY~MaxY) 處理極差。
);
