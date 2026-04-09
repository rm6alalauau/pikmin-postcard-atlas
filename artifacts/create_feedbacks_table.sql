-- 實作 意見回饋系統 (feedbacks) 資料表

-- 1. 建立核心資料表
CREATE TABLE IF NOT EXISTS public.feedbacks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL, -- 留空代表訪客匿名回報
    type TEXT NOT NULL,                  -- 回報類型 ('缺漏明信片', '錯誤回報', '功能建議', '其他')
    content TEXT NOT NULL,               -- 使用者填寫的內容與座標
    discord_image_url TEXT,              -- 託管在 Discord CDN 上的圖片永久連結
    contact_email TEXT,                  -- 聯絡信箱 (選填)
    status TEXT DEFAULT '處理中' NOT NULL, -- 狀態 ('處理中', '已回覆', '已完成')
    admin_reply TEXT,                    -- 管理員 (您) 留在後台的回覆內容
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 設定 RLS (資料列層級安全性) 權限
ALTER TABLE public.feedbacks ENABLE ROW LEVEL SECURITY;

-- 任何人 (包含訪客) 都可以「新增」回報單
CREATE POLICY "Allow public insert to feedbacks" 
ON public.feedbacks FOR INSERT 
TO public 
WITH CHECK (true);

-- 登入的使用者只能「讀取」自己綁定 user_id 的回報單 (用於未來開發「我的回報紀錄」)
CREATE POLICY "Allow users to view own feedbacks" 
ON public.feedbacks FOR SELECT 
TO authenticated 
USING (auth.uid() = user_id);

-- 提醒：
-- 您身為專案管理員，操作 Supabase Dashboard 時預設具備 Bypass RLS 的最高權限
-- 因此您可以直接在 Table Editor 裡面看到所有人的回報單，並盡情編輯 status 與 admin_reply！
