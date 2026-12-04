# 🌿 Pikmin Postcard Atlas

> **探索全球的 Pikmin Bloom 明信片地標，點亮你的收藏圖鑑。**

> **⚠️ 專案停更與靜態典藏公告**
>
> 本專案已正式停止營運與維護，並轉為**純靜態離線典藏版**（不再串接 Supabase 與 Cloudflare Pages Functions）：
> - **網域停用時間**：`pikmin-atlas.com` 預計僅維持至 **2027 年 3 月 30 日（Mar 30, 2027）**。
> - **離線資料保留**：完整明信片目錄資料包目前存放於 R2，下載至瀏覽器 IndexedDB 後即可離線使用雷達、探索畫廊與搜尋功能。
> - **GitHub Pages 部署**：本倉庫已附帶 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)，於 GitHub Repository Settings → Pages 選擇 **GitHub Actions** 即可直接以靜態網站公開託管。若之後將 R2 切換至 `*.r2.dev` 公開網址，只需在 Repository Variables 設定 `POSTCARD_DATA_MANIFEST_URL` 並重新觸發部署即可。
> - 原本的線上社群互動功能（Google 登入、持有者清單、願望清單、熱門排行、貢獻與意見回報）已停用；下方舊版 Supabase / API 章節僅作歷史架構參考。

**Production URL (until Mar 30, 2027)**: [https://pikmin-atlas.com](https://pikmin-atlas.com)

---

## 目錄

- [專案概述](#專案概述)
- [技術棧](#技術棧)
- [專案架構](#專案架構)
  - [目錄結構](#目錄結構)
  - [架構圖](#架構圖)
  - [Provider 層級](#provider-層級)
- [頁面與功能](#頁面與功能)
- [設計風格與樣式系統](#設計風格與樣式系統)
  - [色彩系統](#色彩系統)
  - [字型](#字型)
  - [元件樣式](#元件樣式)
  - [動畫系統](#動畫系統)
  - [響應式佈局](#響應式佈局)
- [國際化 (i18n)](#國際化-i18n)
- [多區域系統](#多區域系統)
- [API 參考](#api-參考)
  - [公開讀取 API (Cloudflare Pages Functions Proxy)](#公開讀取-api-cloudflare-pages-functions-proxy)
  - [認證寫入 API (直連 Supabase, RLS 保護)](#認證寫入-api-直連-supabase-rls-保護)
  - [回饋 API](#回饋-api)
- [Supabase 資料庫](#supabase-資料庫)
  - [表結構 (Schema)](#表結構-schema)
  - [RPC 函數](#rpc-函數)
  - [索引 (Indexes)](#索引-indexes)
  - [Row Level Security (RLS)](#row-level-security-rls)
  - [觸發器 (Triggers)](#觸發器-triggers)
  - [Migration 演進史](#migration-演進史)
- [效能優化策略](#效能優化策略)
- [SEO](#seo)
- [部署架構](#部署架構)
- [環境變數](#環境變數)
- [本地開發](#本地開發)

---

## 專案概述

Pikmin Postcard Atlas 是一個以 **Pikmin Bloom** 遊戲中的明信片地標為核心的社群圖鑑平台。玩家可以：

1. **📡 周邊雷達** — 透過 GPS 定位，查看附近有哪些明信片地標（支援清單和地圖模式）
2. **🖼️ 探索畫廊** — 以 Masonry 瀑布流瀏覽全球明信片，支援標籤篩選、子區域篩選、關鍵字搜尋、熱門排行
3. **🎒 我的背包** — Google OAuth 登入後管理自己持有的明信片、設定好友代碼、切換語系/主題/區域、提交意見回饋

---

## 技術棧

| 層級 | 技術 |
|------|------|
| **Framework** | Next.js 16.2.1 (App Router, Static Export `output: 'export'`) |
| **UI Library** | React 19.2.4 + MUI v7 (Material Design 3 風格) |
| **CSS** | Emotion (MUI 內建) + TailwindCSS v4 (全域基礎) + 自訂 `globals.css` |
| **地圖** | Leaflet 1.9 + react-leaflet 5 |
| **佈局** | react-masonry-css (瀑布流) |
| **後端** | Supabase (PostgreSQL + PostGIS + Auth + RLS) |
| **API Proxy** | Cloudflare Pages Functions (Edge Workers) |
| **驗證** | Supabase Auth (Google OAuth) |
| **反濫用** | Cloudflare Turnstile (預留) |
| **回饋通知** | Discord Webhook |
| **分析** | Google Analytics 4 (GA4) |
| **部署** | Cloudflare Pages (靜態匯出 + Edge Functions) |

---

## 專案架構

### 目錄結構

```
Pikmin_Postcard_Hub/
├── src/
│   ├── app/                          # Next.js App Router
│   │   ├── layout.tsx                # Root Layout (字型、GA4、ThemeProvider)
│   │   ├── globals.css               # 全域樣式
│   │   ├── robots.ts                 # SEO robots.txt
│   │   ├── sitemap.ts                # SEO sitemap.xml
│   │   └── [locale]/                 # 動態語系路由
│   │       ├── layout.tsx            # 語系 Layout (Providers、SEO metadata)
│   │       ├── page.tsx              # 首頁 (auto redirect → /radar)
│   │       ├── explore/page.tsx      # 探索畫廊頁
│   │       ├── radar/page.tsx        # 周邊雷達頁
│   │       └── profile/page.tsx      # 我的背包頁
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppShell.tsx          # 主要外殼 (SideNav + BottomNav + Content)
│   │   │   ├── SideNav.tsx           # 桌面版側邊導航 (Rail/Drawer)
│   │   │   └── BottomNav.tsx         # 行動版底部導航
│   │   ├── pages/
│   │   │   ├── RadarPageContent.tsx  # 雷達頁主體 (GPS + 快取 + 地圖/列表)
│   │   │   ├── ExplorePageContent.tsx# 探索頁主體 (Masonry + 搜尋 + 篩選)
│   │   │   └── ProfilePageContent.tsx# 個人頁主體 (登入 + 設定 + 背包)
│   │   ├── shared/
│   │   │   ├── PostcardDetailModal.tsx# 明信片詳情 (全螢幕 Bottom Sheet)
│   │   │   └── FeedbackModal.tsx     # 意見回饋表單
│   │   ├── radar/
│   │   │   └── MapView.tsx           # Leaflet 地圖元件 (動態載入)
│   │   ├── profile/
│   │   │   └── MyFeedbacks.tsx       # 我的回報列表
│   │   └── providers/
│   │       ├── ThemeProvider.tsx      # 主題切換 (Light/Dark/System)
│   │       ├── AuthProvider.tsx       # Supabase Google OAuth
│   │       ├── LocaleProvider.tsx     # 語系管理
│   │       ├── LocaleSync.tsx        # URL ↔ localStorage 語系同步
│   │       └── RegionProvider.tsx     # 區域管理 (GPS 自動偵測)
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── api.ts               # 所有資料存取函數 (Proxy + Direct)
│   │   │   ├── client.ts            # Supabase Browser Client
│   │   │   └── server.ts            # Supabase Server Client
│   │   ├── i18n/
│   │   │   ├── index.ts             # 翻譯核心 (getTranslation)
│   │   │   ├── metadata.ts          # SEO metadata 翻譯
│   │   │   ├── detectLocale.ts      # 語系偵測邏輯
│   │   │   └── locales/
│   │   │       ├── zh-TW.ts         # 繁體中文
│   │   │       ├── ja.ts            # 日本語
│   │   │       ├── en.ts            # English
│   │   │       └── ko.ts            # 한국어
│   │   ├── theme.ts                 # MUI 主題配置 (Light + Dark)
│   │   ├── regions.ts               # 全球區域/子區域定義 + 座標判定
│   │   ├── imageUtils.ts            # Google Photos URL 裁切/縮放
│   │   ├── geoUtils.ts              # 台灣縣市座標判斷 (legacy)
│   │   └── mockData.ts              # 開發用假資料 + 距離格式化工具
│   └── types/
│       └── index.ts                 # TypeScript 型別定義
├── functions/                        # Cloudflare Pages Functions
│   └── api/
│       ├── _shared.ts               # 共用工具 (CORS、Supabase REST 呼叫)
│       ├── feedback.ts              # POST /api/feedback
│       └── postcards/
│           ├── nearby.ts            # POST /api/postcards/nearby
│           ├── random.ts            # POST /api/postcards/random
│           ├── trending.ts          # POST /api/postcards/trending
│           ├── search.ts            # POST /api/postcards/search
│           ├── tags.ts              # GET  /api/postcards/tags
│           ├── count.ts             # GET  /api/postcards/count
│           ├── detail.ts            # POST /api/postcards/detail
│           └── holders.ts           # POST /api/postcards/holders
├── supabase/
│   └── migrations/                   # 14 個 SQL Migration 檔案
├── public/                           # 靜態資源 + PWA Manifest + 重導向規則
├── import_csv.mjs                    # CSV 資料匯入腳本
└── package.json
```

### 架構圖

```
┌──────────────────────────────────────────────────────────┐
│                     使用者瀏覽器                           │
│  ┌─────────────────────────────────────────────────────┐ │
│  │          Next.js Static Export (SPA)                 │ │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐          │ │
│  │  │  Radar   │  │ Explore  │  │ Profile  │          │ │
│  │  │  Page    │  │  Page    │  │  Page    │          │ │
│  │  └────┬─────┘  └────┬─────┘  └────┬─────┘          │ │
│  │       │              │              │                │ │
│  │       v              v              v                │ │
│  │  ┌──────────────────────────────────────────────┐   │ │
│  │  │         src/lib/supabase/api.ts              │   │ │
│  │  │  ┌──────────────┐  ┌─────────────────────┐  │   │ │
│  │  │  │ Public Read  │  │ Authenticated Write │  │   │ │
│  │  │  │ (via Proxy)  │  │ (Direct Supabase)   │  │   │ │
│  │  │  └──────┬───────┘  └───────┬─────────────┘  │   │ │
│  │  └─────────┼──────────────────┼─────────────────┘   │ │
│  └────────────┼──────────────────┼──────────────────────┘ │
└───────────────┼──────────────────┼────────────────────────┘
                │                  │
                v                  v
┌───────────────────────┐  ┌──────────────────┐
│ Cloudflare Pages      │  │                  │
│ Functions (Edge)      │  │   Supabase       │
│ ┌───────────────────┐ │  │  ┌────────────┐  │
│ │ /api/postcards/*  │─┼──┤  │ PostgreSQL │  │
│ │ /api/feedback     │─┤  │  │ + PostGIS  │  │
│ └───────────────────┘ │  │  │ + Auth     │  │
│         │             │  │  │ + RLS      │  │
│         v             │  │  └────────────┘  │
│ ┌───────────────────┐ │  └──────────────────┘
│ │ Discord Webhook   │ │
│ └───────────────────┘ │
└───────────────────────┘
```

### Provider 層級

```tsx
<html>                          // Root Layout
  <ThemeProvider>               // Light / Dark / System
    <LocaleProvider>            // zh-TW / ja / en / ko
      <RegionProvider>          // TW / JP / HK / KR / MY / SG
        <AuthProvider>          // Supabase Google OAuth
          <AppShell>            // SideNav + BottomNav
            {children}          // Page Content
          </AppShell>
        </AuthProvider>
      </RegionProvider>
    </LocaleProvider>
  </ThemeProvider>
</html>
```

---

## 頁面與功能

### 📡 Radar — 周邊雷達 (`/[locale]/radar`)

| 功能 | 說明 |
|------|------|
| GPS 定位 | `navigator.geolocation` 取得使用者位置，失敗時 fallback 到台北 101 座標 |
| 半徑控制 | Slider 500m ~ 5km，localStorage 持久化偏好 |
| 智慧快取 | 每次向 API 請求 10km 緩衝區資料，使用者移動 <2km 時僅做本地過濾 (instant response) |
| 清單模式 | 附距離排序 + 導航按鈕 (Google Maps) |
| 地圖模式 | Leaflet 地圖 + 使用者定位圓 + 明信片標記 + Popup |
| 上限保護 | 超過 300 筆顯示警告，可手動「載入全部」 |

### 🖼️ Explore — 探索畫廊 (`/[locale]/explore`)

| 功能 | 說明 |
|------|------|
| Masonry 瀑布流 | `react-masonry-css` 4/3/2 欄斷點響應式 |
| 區域切換 | 🇹🇼 🇯🇵 🇭🇰 🇰🇷 🇲🇾 🇸🇬 六大區域 |
| 標籤篩選 | 水平捲動 Chip 列 + 🔥 熱門排行模式 |
| 子區域篩選 | 縣市/都道府縣/州 第二行 Chip 篩選器 |
| 關鍵字搜尋 | `ILIKE` 模糊搜尋，最少 2 字元 |
| 隨機洗牌 | shuffle 按鈕，2 秒冷卻防止連點 |
| URL 參數 | `?p=<guid>` 直接開啟特定明信片；`?tag=<tag>` 直接進入標籤篩選 |

### 🎒 Profile — 我的背包 (`/[locale]/profile`)

| 功能 | 說明 |
|------|------|
| Google OAuth | Supabase `signInWithOAuth({ provider: 'google' })` |
| 暱稱/好友代碼 | 編輯 `user_metadata` (nickname, friendCode) |
| 我的明信片 | 列出所有登記的明信片，支援開/關/刪除 |
| 設定面板 | 區域/語系/主題三區塊獨立切換 |
| 意見回饋 | 提交回報 → Discord + Supabase `feedbacks` 表 |
| 我的回報 | 查看歷史回報 + 管理員回覆 |

### 📬 PostcardDetailModal

| 功能 | 說明 |
|------|------|
| 全螢幕 Bottom Sheet | Slide-up transition，Mobile-first 設計 |
| Hero 圖片 | 漸層遮罩 + 標題疊加 |
| Google Maps 導航 | 一鍵導航 |
| 分享連結 | 複製 `/explore?p=<guid>` 到剪貼簿 |
| 標籤管理 | 登入使用者可新增標籤 (上限 8 個，每個最多 10 字) |
| 標籤檢舉 | 登入使用者可檢舉不當標籤 |
| 持有者列表 | 顯示所有活躍持有者 + 好友代碼一鍵複製 |
| 登記持有 | FAB 按鈕開啟表單，提交後自動更新 `user_metadata` |

---

## 設計風格與樣式系統

### 色彩系統

本專案採用 **自然花園風 (Garden-Inspired)** 色彩系統，靈感來自 Pikmin 遊戲角色：

#### Light Mode

| 語意角色 | 色碼 | 來源靈感 |
|----------|------|----------|
| **Primary** | `#4A7C59` (Forest Green) | 🌿 Pikmin 葉子 |
| **Secondary** | `#C17B50` (Terracotta) | 🔴 Red Pikmin |
| **Info** | `#5B8DB8` (Muted Sky Blue) | 🔵 Blue Pikmin |
| **Warning** | `#D4A843` (Golden Yellow) | 🟡 Yellow Pikmin |
| **Background** | `#F9FAF5` (Warm Off-White) | 微綠色調的暖白 |
| **Surface** | `#FFFFFF` | 純白紙面 |
| **Text Primary** | `#1A1C19` | 深苔蘚色 |
| **Divider** | `rgba(116, 121, 109, 0.2)` | 半透明灰綠 |

#### Dark Mode

| 語意角色 | 色碼 |
|----------|------|
| **Primary** | `#A8D5B0` (Pastel Sage) |
| **Secondary** | `#FFDCC8` (Peach Cream) |
| **Info** | `#A4CBE8` (Soft Blue) |
| **Background** | `#1A1C19` (Deep Moss Black) |
| **Surface** | `#2B2D2A` |
| **Text Primary** | `#E2E3DC` |

### 字型

```css
font-family: "Outfit", "Noto Sans TC", -apple-system, BlinkMacSystemFont, sans-serif;
```

- **Outfit** — 拉丁文字主字型 (Google Fonts, `display: swap`)
- **Noto Sans TC** — 中日韓文字 (權重: 300, 400, 500, 700)

### 元件樣式

以 **Material Design 3** 為基礎，通過 MUI `createTheme` 進行全域覆寫：

| 元件 | 樣式特徵 |
|------|----------|
| **Button** | `borderRadius: 20px`, 無 elevation, hover 時帶綠色光暈 |
| **Card** | `borderRadius: 20px`, 極淺陰影 `0 1px 4px rgba(0,0,0,0.06)` |
| **Chip** | `borderRadius: 8px`, `fontWeight: 500` |
| **Dialog** | `borderRadius: 28px` |
| **Switch** | 自訂尺寸 `48×26px`，iOS 風格 thumb |
| **Slider** | 高度 6px, thumb 20px |
| **BottomNavigation** | 高度 80px, 帶頂部 border |
| **Scrollbar** | 6px 寬度，透明 track，半透明 thumb |

### 動畫系統

在 `globals.css` 中定義，全局可用：

| Class 名稱 | 效果 | 用途 |
|------------|------|------|
| `.animate-fade-in-up` | `fadeInUp 0.4s ease-out` | 列表項目進場 |
| `.animate-slide-up` | `slideUp 0.35s cubic-bezier` | Bottom Sheet |
| `.animate-pulse-soft` | `pulse-soft 2s infinite` | 載入中提示 |
| `.animate-float` | `float 3s ease-in-out infinite` | 登入頁圖示浮動 |

列表項目使用 `animationDelay` 實現逐項進場效果，但**限制最多前 15~20 個動畫延遲**，避免大量渲染癱瘓行動裝置。

### 響應式佈局

| 斷點 | 導航方式 | 內容佈局 |
|------|----------|----------|
| **< md (< 900px)** | BottomNavigation (固定底部 80px) | 全寬 + 底部 offset |
| **≥ md (≥ 900px)** | SideNav Rail (72px) / Drawer (240px) | 左側 offset + 彈性寬度 |

AppShell 使用 `position: fixed` SideNav + `margin-left` 動態偏移，搭配 `transition: 0.25s cubic-bezier` 實現平滑展開/收合。

---

## 國際化 (i18n)

### 支援語系

| 代碼 | 語言 | 說明 |
|------|------|------|
| `zh-TW` | 繁體中文 | 預設語系 |
| `ja` | 日本語 | — |
| `en` | English | — |
| `ko` | 한국어 | — |

### 實作方式

- **路由級**：`/[locale]/radar` 靜態參數生成 (`generateStaticParams`)
- **翻譯函數**：`getTranslation(locale, key, params?)` 支援 `{key}` 模板變數
- **偵測優先順序**：localStorage 偏好 → `navigator.language` → 預設 `zh-TW`
- **SEO**：每個語系獨立的 `title`、`description`、`hreflang` alternates
- **子區域翻譯**：所有縣市/都道府縣名稱均有完整的四語翻譯 key

---

## 多區域系統

### 支援區域

| 代碼 | 區域 | 子區域數量 | 說明 |
|------|------|-----------|------|
| `TW` | 🇹🇼 台灣 | 22 (縣市) | 完整子區域 |
| `JP` | 🇯🇵 日本 | 47 (都道府縣) | 完整子區域 |
| `HK` | 🇭🇰 港澳 | 4 (香港島/九龍/新界/澳門) | 完整子區域 |
| `KR` | 🇰🇷 韓國 | 17 (市道) | 完整子區域 |
| `MY` | 🇲🇾 馬來西亞 | 16 (州) | 完整子區域 |
| `SG` | 🇸🇬 新加坡 | 5 (區) | 完整子區域 |

### 座標判定邏輯

1. 以 **Bounding Box** (minLat/maxLat/minLng/maxLng) 判斷座標所屬子區域
2. 當多個 BBox 重疊時，**面積最小者優先**（例如新竹市 vs 新竹縣）
3. 若無命中，**Fallback 到距離最近的子區域中心點** (Haversine)
4. GPS 自動偵測最近國家/區域 (`detectNearestRegion`)

---

## API 參考

### 公開讀取 API (Cloudflare Pages Functions Proxy)

所有公開讀取 API 透過 Cloudflare Pages Functions 代理，使用 **Service Role Key** 呼叫 Supabase，前端不暴露敏感金鑰。

#### `POST /api/postcards/nearby`

取得指定座標附近的明信片 (透過 PostGIS `ST_DWithin`)。

**Request Body:**
```json
{
  "user_lat": 25.0339,
  "user_lng": 121.5645,
  "radius_m": 2000,
  "limit": 300
}
```

**Response:** `Array<{ guid, name, lat, lng, image_url, tags, distance_m, holder_count }>`

**重試機制:** 前端有 3 次階梯式重試 (2.5s → 4s → 5.5s)，應對 Supabase 免費版冷啟動。

---

#### `POST /api/postcards/random`

取得隨機排序的明信片 (透過 Supabase RPC `get_random_postcards`)。

**Request Body:**
```json
{
  "p_limit": 50,
  "p_tag": null,
  "p_min_lat": null,
  "p_max_lat": null,
  "p_min_lng": null,
  "p_max_lng": null,
  "p_country_code": "TW"
}
```

**Response:** `Array<{ guid, name, latitude, longitude, image_url, tags }>`

---

#### `POST /api/postcards/trending`

取得熱門明信片 (依近 7 天持有者數量排序)。

**Request Body:**
```json
{
  "p_limit": 50,
  "p_min_lat": null,
  "p_max_lat": null,
  "p_min_lng": null,
  "p_max_lng": null,
  "p_country_code": "TW"
}
```

**Response:** `Array<{ guid, name, latitude, longitude, image_url, tags, holder_count, recent_holder_count }>`

---

#### `POST /api/postcards/search`

以名稱關鍵字搜尋明信片 (`ILIKE` 模式)。

**Request Body:**
```json
{
  "keyword": "台北",
  "limit": 200,
  "p_country_code": "TW",
  "p_min_lat": null,
  "p_max_lat": null,
  "p_min_lng": null,
  "p_max_lng": null
}
```

**Response:** `Array<{ guid, name, latitude, longitude, image_url, tags }>`

**重試機制:** 前端有 3 次重試 (2s → 3.5s → 5s)。

---

#### `GET /api/postcards/tags`

取得所有不重複的標籤。

**Response:** `string[]` (sorted)

---

#### `GET /api/postcards/count`

取得明信片總數。

**Response:** `{ count: number }`

---

#### `POST /api/postcards/detail`

依 GUID 取得單張明信片完整資料。

**Request Body:**
```json
{ "guid": "abc123" }
```

**Response:** `{ guid, name, latitude, longitude, image_url, tags, ... } | null`

---

#### `POST /api/postcards/holders`

取得某張明信片的活躍持有者清單。

**Request Body:**
```json
{ "postcard_guid": "abc123" }
```

**Response:** `Array<{ id, postcard_guid, user_id, nickname, friend_code, note, is_active, updated_at }>`

(僅回傳 `is_active = true` 者，按 `updated_at DESC` 排序)

---

### 認證寫入 API (直連 Supabase, RLS 保護)

以下操作直接使用 `@supabase/ssr` 客戶端，透過使用者的 Auth Token + RLS Policy 進行權限控管。

| 函數 | 操作 | RLS 規則 |
|------|------|----------|
| `addHolder(guid, nickname, friendCode, note)` | INSERT `holders` | `auth.uid() = user_id` |
| `toggleHolderActive(guid, isActive)` | UPDATE `holders.is_active` | `auth.uid() = user_id` |
| `removeHolder(guid)` | DELETE `holders` (含 `.select()` 驗證) | `auth.uid() = user_id` |
| `fetchUserPostcards()` | SELECT `holders` JOIN `postcards` | `auth.uid() = user_id` |
| `addPostcardTag(guid, tag)` | RPC `add_postcard_tag` | 需登入 |
| `reportPostcardTag(guid, tag)` | INSERT `tag_reports` | 需登入，UNIQUE 防重複 |
| `fetchUserFeedbacks()` | SELECT `feedbacks` | `auth.uid() = user_id` |

### 回饋 API

#### `POST /api/feedback`

接收 `multipart/form-data`，支援圖片附件。

**流程:**
1. IP 頻率限制 (60 秒 / 次)
2. 解析 JWT Token 識別使用者身份
3. 轉發至 **Discord Webhook** (含 Embed + 附件)
4. 取回 Discord CDN 圖片 URL
5. 寫入 Supabase `feedbacks` 表

**Rate Limiting:** Edge 記憶體 `Map<IP, timestamp>`，超過 1000 IP 自動清空。

---

## Supabase 資料庫

### 表結構 (Schema)

#### `postcards` — 明信片主表 (靜態資料)

| 欄位 | 型別 | 說明 |
|------|------|------|
| `guid` | `TEXT` PK | 唯一識別碼 |
| `name` | `TEXT` NOT NULL | 地標名稱 |
| `latitude` | `DOUBLE PRECISION` NOT NULL | 緯度 |
| `longitude` | `DOUBLE PRECISION` NOT NULL | 經度 |
| `location` | `GEOGRAPHY(POINT, 4326)` | PostGIS geography (by trigger) |
| `image_url` | `TEXT` | Google Photos 圖片 URL |
| `tags` | `TEXT[]` DEFAULT `'{}'` | 標籤陣列 |
| `country_code` | `VARCHAR(2)` NOT NULL | 國家代碼 (TW/JP/HK/KR/MY/SG) |
| `created_at` | `TIMESTAMPTZ` | 建立時間 |

#### `holders` — 持有者表 (動態資料)

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `UUID` PK | 自動生成 |
| `postcard_guid` | `TEXT` FK → postcards | 關聯明信片 |
| `user_id` | `UUID` FK → auth.users | 使用者 |
| `nickname` | `TEXT` NOT NULL | 暱稱 |
| `friend_code` | `TEXT` NOT NULL | 好友代碼 |
| `note` | `TEXT` | 備註 |
| `is_active` | `BOOLEAN` DEFAULT `TRUE` | 是否活躍 |
| `created_at` | `TIMESTAMPTZ` | 建立時間 |
| `updated_at` | `TIMESTAMPTZ` | 更新時間 (by trigger) |

#### `feedbacks` — 意見回饋表

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `UUID` PK | 自動生成 |
| `user_id` | `UUID` | 使用者 (可為 null = 訪客) |
| `type` | `TEXT` | 類型 (錯誤回報/缺漏明信片/功能建議/其他) |
| `content` | `TEXT` | 內容 |
| `contact_email` | `TEXT` | 聯絡信箱 |
| `discord_image_url` | `TEXT` | Discord CDN 附圖 URL |
| `status` | `TEXT` | 狀態 (處理中/已回覆/已完成/關閉) |
| `admin_reply` | `TEXT` | 管理員回覆 |
| `created_at` | `TIMESTAMPTZ` | 建立時間 |

#### `tag_reports` — 標籤檢舉表

| 欄位 | 型別 | 說明 |
|------|------|------|
| `postcard_guid` | `TEXT` | 目標明信片 |
| `tag` | `TEXT` | 被檢舉標籤 |
| `user_id` | `UUID` | 檢舉人 |

UNIQUE constraint `(postcard_guid, tag, user_id)` 防止重複檢舉。

---

### RPC 函數

#### `nearby_postcards(user_lat, user_lng, radius_m, max_limit)`

- **用途**: 雷達頁的核心查詢
- **技術**: PostGIS `ST_DWithin` + `ST_Distance` 空間查詢
- **JOIN**: LEFT JOIN `holders` 計算每張明信片的活躍持有者數量
- **排序**: `distance_m ASC`
- **限制**: `max_limit = 300`，傳入 `-1` 不設限
- **Revision**: Migration 014 — 加入 `max_limit` 參數防止都會區過多資料拖慢客戶端

#### `get_random_postcards(p_limit, p_tag, p_min_lat, p_max_lat, p_min_lng, p_max_lng, p_country_code)`

- **用途**: 探索頁隨機畫廊
- **策略 (最終版 Migration 013 — Rock Solid Edition)**:
  1. **全國模式** (無 bbox): `TABLESAMPLE SYSTEM(2)` 磁碟頁面級抽樣 — 只讀取 2% 的磁碟頁面
  2. **縣市模式** (有 bbox): 使用 `CTE fast_pool` 先取前 3000 筆 (Hard Limit)，再 `ORDER BY RANDOM() LIMIT p_limit` — 保證 0.1s 內完成

#### `get_trending_postcards(p_limit, p_min_lat, p_max_lat, p_min_lng, p_max_lng, p_country_code)`

- **用途**: 探索頁熱門排行
- **邏輯**: JOIN `holders`，COUNT 近 7 天新增的持有者 (`FILTER WHERE created_at >= NOW() - INTERVAL '7 days'`)
- **排序**: `recent_holder_count DESC, holder_count DESC`

#### `add_postcard_tag(p_guid, p_tag)`

- **用途**: 登入使用者新增標籤
- **操作**: `UPDATE postcards SET tags = array_append(tags, p_tag)`

---

### 索引 (Indexes)

| 索引名稱 | 類型 | 欄位 | 用途 |
|----------|------|------|------|
| `idx_postcards_location` | **GiST** | `location` (geography) | PostGIS 空間查詢加速 (`ST_DWithin`) |
| `idx_postcards_country_code` | **B-Tree** | `country_code` | 按國家碼快速篩選 |
| `idx_postcards_country_lat_lng` | **B-Tree (Composite)** | `(country_code, latitude, longitude)` | 縣市模式 bbox 查詢加速 |
| `idx_holders_postcard` | **B-Tree** | `postcard_guid` | holders JOIN 加速 |
| `idx_holders_user` | **B-Tree** | `user_id` | 使用者個人明信片列表加速 |

> **重要**: Migration 012 嘗試建立 PostGIS GiST 空間索引作為 bbox 查詢的替代方案，但最終在 Migration 013 中放棄此策略，改用 **Hard Limit Pool (3000 筆)** 方案確保穩定性。最終使用的是 B-Tree 複合索引 `(country_code, latitude, longitude)`。

---

### Row Level Security (RLS)

| 表 | 操作 | 角色 | 條件 |
|----|------|------|------|
| `postcards` | SELECT | anon, authenticated | `true` (公開讀取) |
| `holders` | SELECT | anon, authenticated | `is_active = true AND updated_at > NOW() - INTERVAL '3 months'` |
| `holders` | INSERT | authenticated | `auth.uid() = user_id` |
| `holders` | UPDATE | authenticated | `auth.uid() = user_id` |
| `holders` | DELETE | authenticated | `auth.uid() = user_id` |

> **設計決策**: 超過 3 個月未更新的 holders 在 SELECT 時自動隱藏，確保資料新鮮度。

---

### 觸發器 (Triggers)

| 觸發器 | 表 | 時機 | 功能 |
|--------|-----|------|------|
| `trigger_update_postcard_location` | `postcards` | BEFORE INSERT/UPDATE OF lat, lng | 自動從 `lat/lng` 生成 PostGIS `GEOGRAPHY(POINT)` |
| `trigger_holders_updated_at` | `holders` | BEFORE UPDATE | 自動更新 `updated_at` 欄位 |

---

### Migration 演進史

| # | 檔案 | 說明 |
|---|------|------|
| 001 | `initial_schema.sql` | 建立 `postcards` + `holders` 表、PostGIS 擴充、GiST 索引、RLS、`nearby_postcards` RPC |
| 002 | `add_country_code.sql` | 新增 `country_code` VARCHAR(2)、B-Tree 索引 |
| 004 | `update_trending_rpc.sql` | 新增 `get_trending_postcards` RPC (支援 bbox) |
| 005 | `update_rpcs.sql` | 為 random/trending RPC 加入 `p_country_code` 參數 |
| 006 | `optimize_random.sql` | 🚀 引入 `TABLESAMPLE BERNOULLI(5)` 解決全國模式 ORDER BY RANDOM 超時 |
| 007 | `final_fix_all_rpcs.sql` | 🚀 改用 `TABLESAMPLE SYSTEM(2)`（頁面級抽樣更快）+ 修正 `search_path` |
| 008 | `fix_trending_table_name.sql` | 🐛 修正 trending RPC 的表名 (`postcard_holders` → `holders`) |
| 009 | `optimize_bbox.sql` | 🚀 Hybrid Random Sampling — 先 SYSTEM(20) 快速掃描，不足再 fallback 全表 |
| 010 | `add_spatial_index.sql` | 建立 `(country_code, latitude, longitude)` 複合 B-Tree 索引 |
| 011 | `ultimate_random.sql` | 🚀 Probability Filtering — 依地理面積動態算出取樣機率，`random() < v_prob` |
| 012 | `revert_to_stable_random.sql` | ⚠️ 嘗試建立 PostGIS GiST 空間索引（最終未生效） |
| 013 | `rock_solid_random.sql` | ✅ **最終方案** — Hard Limit Pool (3000 筆 CTE)，保證 0.1s 內完成 |
| 014 | `optimize_radar.sql` | 🚀 雷達 RPC 加入 `max_limit` 參數 (防止都會區數千筆資料拖慢客戶端) |

---

## 效能優化策略

### 前端

| 策略 | 說明 |
|------|------|
| **Google Photos 縮放** | `=s112-c` (thumbnail), `=s600` (card), `=s800` (hero) — 節省 80%+ 頻寬 |
| **Leaflet 動態載入** | `next/dynamic` + `ssr: false`，僅在地圖模式時載入 |
| **雷達智慧快取** | 10km buffer fetch + 本地 Haversine 過濾，移動 <2km 不觸發 API |
| **動畫延遲限制** | 列表/卡片動畫 `animationDelay` 最多前 15~20 個，避免渲染阻塞 |
| **Debounce** | 半徑變更 300ms debounce 防止 slider 瘋狂觸發 API |
| **Shuffle 冷卻** | 2 秒 cooldown 防止連點 |
| **Race condition 防護** | `active` flag 防止非同步載入覆蓋最新結果 |
| **Proxy 重試** | 階梯式重試 (2.5s/4s/5.5s)，應對 Supabase 免費版冷啟動 |

### 後端 (Supabase)

| 策略 | 說明 |
|------|------|
| **TABLESAMPLE SYSTEM(2)** | 全國模式僅讀取 2% 磁碟頁面，避免全表排序 |
| **Hard Limit Pool** | 縣市模式限制 CTE 最多 3000 筆再洗牌 |
| **Composite Index** | `(country_code, latitude, longitude)` 加速 bbox 查詢 |
| **PostGIS GiST** | `location` geography 欄位的空間索引加速 `ST_DWithin` |

---

## SEO

| 項目 | 實作 |
|------|------|
| **sitemap.xml** | 自動生成所有語系 × 頁面的組合 (12 entries) |
| **robots.txt** | `allow: /`, sitemap URL |
| **hreflang** | 每頁生成 `zh-TW`, `ja`, `en`, `ko`, `x-default` alternates |
| **meta description** | 每語系獨立的描述文字 |
| **Open Graph** | title, description, url, siteName, type |
| **title template** | `%s | Pikmin 明信片圖鑑` 分層模板 |
| **PWA Manifest** | `site.webmanifest` + 192/512 icon |
| **Apple Touch Icon** | 180×180 |
| **Favicon** | SVG + ICO + 96×96 PNG |

---

## 部署架構

```
GitHub → Cloudflare Pages
         ├── Static Files (Next.js export → /out/)
         ├── Pages Functions (functions/api/*)
         └── _redirects (/ → /zh-TW/)
```

- **build 指令**: `next build` (Static Export)
- **輸出目錄**: `out/`
- **Edge Functions**: `functions/api/` 自動部署為 Cloudflare Pages Functions
- **重定向**: `public/_redirects` 將裸路徑 `/explore` → `/zh-TW/explore`

---

## 環境變數

### 前端 (Build Time)

| 變數 | 說明 |
|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 專案 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase 公開 Anon Key |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile Site Key (預留) |

### Cloudflare Pages Functions (Runtime)

| 變數 | 說明 |
|------|------|
| `SUPABASE_URL` | Supabase 專案 URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Service Role Key (⚠️ 絕不暴露至前端) |
| `DISCORD_WEBHOOK_URL` | Discord 回饋頻道 Webhook URL |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile Secret Key (預留) |

---

## 本地開發

```bash
# 1. Clone & Install
git clone <repo>
cd Pikmin_Postcard_Hub
npm install

# 2. 建立環境變數
cp .env.local.example .env.local
# 填入 Supabase URL, Anon Key

# 3. 啟動開發伺服器
npm run dev

# 4. 開啟瀏覽器
# http://localhost:3000/zh-TW/radar
```

> **注意**: 本地開發時 Cloudflare Pages Functions 不會自動運行。
> 公開讀取 API 需用 `wrangler pages dev` 或直接指向 production 的 proxy URL。

### 資料匯入

```bash
# 將 portals.csv 匯入 Supabase
node import_csv.mjs
```
