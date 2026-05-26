# 🌍 Geographic Classification System

> **最後更新**: 2026-05-07  
> 本文件記錄了系統中所有國家/地區的 `sub_region` 分類方式、使用的資料來源、以及名稱映射規則。

---

## 概述

每張明信片在資料庫中都有一個 `sub_region` 欄位，用來標示它所在的行政區域。  
系統使用兩種分類方法：

| 方法 | 精度 | 說明 |
|------|------|------|
| **GADM 多邊形** (Point-in-Polygon) | ✅ 最高 | 使用 GADM 官方行政邊界的 GeoJSON 多邊形，逐點判斷座標落在哪個行政區內 |
| **座標距離法** (Bounding Box) | ⚠️ 中等 | 在 `regions.ts` 中定義每個區域的 bounding box，取最近中心點作為分類依據 |

---

## 各國分類狀態

### ✅ GADM 多邊形分類（高精度）

這些國家使用 GADM 行政邊界做精確的 Point-in-Polygon 分類。

| 國家 | 代碼 | GADM 層級 | 行政區數 | GADM 檔案 | 備註 |
|------|------|-----------|---------|-----------|------|
| 🇹🇼 台灣 | `TW` | Level 2 (縣市) | 22 | `gadm41_TWN_2.json` | 使用 `NL_NAME_2`（中文名） |
| 🇯🇵 日本 | `JP` | Level 1 (都道府縣) | 47 | `gadm41_JPN_1.json` | 使用 `NL_NAME_1`（日文名） |
| 🇰🇷 韓國 | `KR` | Level 1 (市道) | 17 | `gadm41_KOR_1.json` | 使用 `NL_NAME_1`（韓文名），有 3 個特殊映射 |
| 🇲🇾 馬來西亞 | `MY` | Level 1 (州) | 16 | `gadm41_MYS_1.json` | 使用 `NAME_1`（英文名），有 4 個特殊映射 |
| 🇸🇬 新加坡 | `SG` | Level 1 (區域) | 5 | `gadm41_SGP_1.json` | 使用 `NAME_1` |
| 🇬🇷 希臘 | `GR` | Level 1 (大區) | — | `gadm41_GRC_1.json` | 已設定，尚未匯入資料 |
| 🇮🇸 冰島 | `IS` | Level 1 (地區) | — | `gadm41_ISL_1.json` | 已設定，尚未匯入資料 |

### ⚡ 座標距離法分類（大區域）

這些國家使用 `regions.ts` 中定義的 bounding box 做分類，精度較低但適合大面積國家。

| 國家 | 代碼 | 分區數 | 分區方式 | 備註 |
|------|------|--------|---------|------|
| 🇭🇰 香港 | `HK` | 4 | 香港島、九龍、新界、澳門 | 以地理範圍 bounding box 分類 |
| 🇹🇭 泰國 | `TH` | 7 | 曼谷 + 6 大區（北/中/南/東/西/東北） | 大區域分類 |
| 🇻🇳 越南 | `VN` | 6 | 河內、胡志明市 + 4 大區 | 大區域分類 |
| 🇪🇬 埃及 | `EG` | 7 | 開羅、亞歷山卓 + 5 大區 | 大區域分類 |

> **未來升級路徑**: 如需更精確的分類，可為這些國家加入 GADM GeoJSON 支援，  
> 但需要同步更新 `regions.ts` 的 sub_region 定義和所有語言的翻譯檔。

---

## 名稱映射表 (NAME_MAP)

GADM 的行政區名稱有時與我們系統使用的名稱不同，需要透過 `NAME_MAP` 做轉換。

### 🇹🇼 台灣
| GADM 名稱 | 系統名稱 | 原因 |
|-----------|---------|------|
| `台中` | `台中市` | GADM 缺「市」字 |
| `台南` | `台南市` | GADM 缺「市」字 |
| `馬祖列島` | `連江縣` | GADM 用地理名，我們用行政名 |

### 🇲🇾 馬來西亞
| GADM 名稱 | 系統名稱 | 原因 |
|-----------|---------|------|
| `KualaLumpur` | `Kuala Lumpur` | GADM 無空格 |
| `PulauPinang` | `Penang` | 馬來語名 vs 通用英文名 |
| `NegeriSembilan` | `Negeri Sembilan` | GADM 無空格 |
| `Trengganu` | `Terengganu` | 拼寫差異 |

### 🇰🇷 韓國 (NAME_1 英文 → 韓文)
| GADM NAME_1 | 系統名稱 |
|-------------|---------|
| `Seoul` | `서울특별시` |
| `Busan` | `부산광역시` |
| `Daegu` | `대구광역시` |
| `Incheon` | `인천광역시` |
| `Gwangju` | `광주광역시` |
| `Daejeon` | `대전광역시` |
| `Ulsan` | `울산광역시` |
| `Sejong` | `세종특별자치시` |
| `Gyeonggi-do` | `경기도` |
| `Gangwon-do` | `강원특별자치도` |
| `Chungcheongbuk-do` | `충청북도` |
| `Chungcheongnam-do` | `충청남도` |
| `Jeollabuk-do` | `전북특별자치도` |
| `Jeollanam-do` | `전라남도` |
| `Gyeongsangbuk-do` | `경상북도` |
| `Gyeongsangnam-do` | `경상남도` |
| `Jeju` | `제주특별자치도` |

### 🇰🇷 韓國 (NL_NAME 韓文舊名/錯誤名 → 正確韓文)
| GADM NL_NAME_1 | 系統名稱 | 原因 |
|----------------|---------|------|
| `대전광역시(大田廣域市` | `대전광역시` | GADM 帶了不完整的中文括號 |
| `강원도` | `강원특별자치도` | 行政區更名（2023年改制） |
| `전라북도` | `전북특별자치도` | 行政區更名（2024年改制） |

---

## 相關檔案

| 檔案 | 用途 |
|------|------|
| `src/lib/regions.ts` | 定義所有國家的 sub_region 清單、bounding box、翻譯 key |
| `fix_all_regions.mjs` | 🔧 全國家批次校正腳本（GADM 多邊形精確比對） |
| `fix_boundaries_exact.mjs` | 🔧 單國校正腳本（舊版，功能已被 fix_all_regions.mjs 取代） |
| `import_csv.mjs` | 📥 CSV 匯入腳本（匯入時即套用 GADM 分類） |
| `.geojson_cache/` | 📁 GADM GeoJSON 快取目錄 |
| `src/lib/i18n/locales/*.ts` | 🌐 各語言的 sub_region 翻譯 |

---

## 工具使用指南

### 全國家校正
```bash
# 跑所有支援 GADM 的國家
node fix_all_regions.mjs

# 只跑特定國家
node fix_all_regions.mjs MY KR

# 特點:
# - 每次取 500 筆，不會 timeout
# - 逐筆 Point-in-Polygon 比對
# - 可隨時 Ctrl+C 中斷，不影響已修正的資料
# - 查詢失敗自動重試
```

### 匯入新國家資料
```bash
node import_csv.mjs <csv_file> <country_code>
```

### 新增國家的步驟
1. 在 `GADM_CONFIG`（`fix_all_regions.mjs`, `fix_boundaries_exact.mjs`, `import_csv.mjs`）加入 GADM 設定
2. 如有名稱差異，在 `NAME_MAP` 加入映射
3. 在 `src/lib/regions.ts` 加入 sub_region 定義
4. 在 `src/lib/i18n/locales/*.ts` 加入翻譯
5. 執行 `node fix_all_regions.mjs <CC>` 校正資料

---

## 已知限制

- **海上/離島**: GADM 簡化多邊形可能不包含小島嶼、碼頭、填海區域，這些點位會保留原有的 sub_region 不做修改
- **大區域分類國家**: HK、TH、VN、EG 使用 bounding box 方式，可能因為 box 重疊導致邊界附近分類不精確
- **GADM 資料版本**: 目前使用 GADM 4.1，若行政區有新的更名或合併，需手動更新 NAME_MAP
