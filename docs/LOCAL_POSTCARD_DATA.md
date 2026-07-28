# 本地明信片資料部署

完整明信片目錄由 CSV 匯出成 R2 資料包，瀏覽器下載後存入 IndexedDB。Supabase 只保留登入、社群互動快照、人工新增明信片、社群標籤、回報與貢獻資料，不再作為完整 `postcards` 來源。

## 1. 先執行資料庫 migration

在 Supabase SQL Editor 完整執行：

```text
supabase/migrations/023_denormalize_postcard_activity.sql
```

它會把既有持有／願望清單／標籤回報補上明信片快照，另存 `manual_` 人工資料與非空標籤。這個 migration 不會刪除舊 `postcards` 表，方便新版本驗證期間回復。

## 2. 匯出資料包

`.env.local` 必須包含：

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

完整匯出必須提供 CSV 來源：

```bash
npm run data:export -- --csv-dir="C:\path\to\postcards"
```

`--csv-dir` 會遞迴尋找各國子資料夾中的 `portals.csv`。台灣若同時存在 `portals_filtered.csv`，會使用 filtered 檔並忽略同層 `portals.csv`。CSV 沒有 `country_code` 時，會依 `taiwan`、`japan`、`south_korea`、`uk` 等資料夾名稱推斷。

也可以匯出單一國家：

```bash
npm run data:export -- --csv="C:\path\to\postcards\uk\portals.csv" --countries=GB
```

匯出器會：

- 使用目前專案的分類規則重新產生 `sub_region`。
- 從 Supabase `manual_postcards` 合併台灣、日本人工新增資料。
- 從 `postcard_tag_data` 合併社群標籤，且不覆蓋 CSV 原有標籤。
- 依 GUID 去重，略過缺少必要欄位、座標越界或含無效 UTF-8 替代字元的紀錄。

沒有 `--csv` 或 `--csv-dir` 會直接中止；匯出器不再從 Supabase `postcards` 表產生完整資料包。

輸出位於 `dist/postcard-data/`：每國一個 `*.ndjson.gz`、一份 `manifest.json`，以及依 GUID SHA-256 前 12 bits 分成 4,096 片的版本化查詢索引。索引會在國家資料包完成後自動產生並逐片重新讀回驗證；如只需臨時重建國家資料包，可加 `--skip-lookup`。

## 3. 上傳到 R2

將 `dist/postcard-data/` 內所有檔案上傳至同一個公開目錄，建議設定：

- `manifest.json`: `Content-Type: application/json`
- `*.ndjson.gz`: `Content-Type: application/gzip`，不要另外設定 `Content-Encoding: gzip`
- `guid-index/**/*.bin`: `Content-Type: application/json`、`Content-Encoding: gzip`、`Cache-Control: public, max-age=31536000, immutable`
- CORS 的 `Access-Control-Allow-Origin` 包含 Preview 與正式網站域名

資料包本身已 gzip 壓縮。若 CDN 額外設定 `Content-Encoding: gzip`，瀏覽器可能自動解壓，下載進度便無法用壓縮檔大小精確計算。

GUID 索引刻意使用版本化的 `.bin` 物件，因此設定 `Content-Encoding: gzip` 讓瀏覽器透明解壓是正確的。索引版本由全部 4,096 個實際分片 checksum 產生；匯出器也會核對來源 bundle checksum。跨國重複 GUID 只有在名稱、座標與圖片完全一致時才合併，標籤取聯集，國家則依國碼排序選擇固定結果；詳細項目記錄在本機 `report.json`。

完整發布順序必須是：先上傳有變更的國家資料包，再上傳所有新版本索引分片，最後才更新 `manifest.json`。索引與 manifest 可用以下指令自動依正確順序上傳；中斷後再次執行會從本機 checkpoint 繼續：

```bash
npm run data:lookup:upload
```

大量分片建議另外設定具 R2 寫入權限的 `CLOUDFLARE_API_TOKEN` 與 `CLOUDFLARE_ACCOUNT_ID`；上傳器會自動改用單一程序 API 傳輸。未設定時會使用目前登入的 Wrangler CLI，功能相同且可續傳，但 4,096 次 CLI 啟動會明顯較慢。

若國家資料包沒有變更，只需重新產生索引可執行：

```bash
npm run data:lookup
```

建議在 Cloudflare 對 `guid-index/` 設定忽略 query string 的 Cache Rule，避免任意查詢參數繞過快取；對 `manifest.json` 可設定 Cache Everything、Edge TTL 5 分鐘。版本化分片本身可長期快取，mutable manifest 最長約 5 分鐘切換至新版。

## 4. 設定網站

在建置環境設定：

```dotenv
NEXT_PUBLIC_POSTCARD_DATA_MANIFEST_URL=https://data.example.com/postcard-data/manifest.json
```

這是建置期變數，修改後需要重新建置網站。

## 5. 更新資料

重新執行匯出並依上一節順序更新 R2。`manifest.json` 的 `version` 使用匯出時間；使用者開啟「離線資料」時會看到更新提示。資料以 5,000 筆為一批寫入 IndexedDB，失敗時會清除當次不完整資料並重試。GUID 索引使用內容版本路徑，不應覆寫舊版本；至少保留到 CDN TTL 結束，再定期只保留最近 2–3 版。
