-- ==========================================
-- 願望清單 (Wishlists) 資料表
-- 讓使用者記錄「想要的」明信片，可選擇公開或私人
-- ==========================================

CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  postcard_guid TEXT NOT NULL REFERENCES public.postcards(guid) ON DELETE CASCADE,
  is_public BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, postcard_guid)
);

CREATE INDEX IF NOT EXISTS idx_wishlists_user ON public.wishlists(user_id);
CREATE INDEX IF NOT EXISTS idx_wishlists_postcard ON public.wishlists(postcard_guid);

-- RLS
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;

-- 公開的願望清單所有人可見；私人的只有本人可見
CREATE POLICY "wishlists_select" ON public.wishlists
  FOR SELECT TO anon, authenticated
  USING (is_public = true OR auth.uid() = user_id);

-- 僅本人可新增
CREATE POLICY "wishlists_insert" ON public.wishlists
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 僅本人可更新（切換公開/私人）
CREATE POLICY "wishlists_update" ON public.wishlists
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

-- 僅本人可刪除
CREATE POLICY "wishlists_delete" ON public.wishlists
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
