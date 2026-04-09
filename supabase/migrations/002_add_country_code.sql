-- ==========================================================
-- Migration: Add Country Code to Postcards Table
-- ==========================================================

-- 1. 新增 country_code 欄位 (長度為 2 的字串，例如 'TW', 'JP')
ALTER TABLE public.postcards 
ADD COLUMN country_code VARCHAR(2);

-- 2. 將目前資料庫內所有的「空值」設定為 'TW' (台灣)
UPDATE public.postcards 
SET country_code = 'TW' 
WHERE country_code IS NULL;

-- 3. （可選但強烈建議）設定該欄位不允許為空值 (NOT NULL)，確保未來資料完整性
ALTER TABLE public.postcards 
ALTER COLUMN country_code SET NOT NULL;

-- 4. 建立索引 (B-Tree Index)
-- 未來在 "探索(Explore)" 頁籤若設計成下拉選單過濾國家時，可以極速抓出該國資料
CREATE INDEX IF NOT EXISTS idx_postcards_country_code ON public.postcards(country_code);
