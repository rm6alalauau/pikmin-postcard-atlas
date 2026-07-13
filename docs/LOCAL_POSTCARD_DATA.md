# 本地明信片資料部署

`postcards` 公開查詢已改由瀏覽器 IndexedDB 提供；Supabase 仍保留登入、熱門排行、持有者、願望清單、標籤寫入、回報與貢獻資料。

## 1. 匯出資料包

`.env.local` 必須包含：

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

若所有分區 CSV 都放在同一個資料夾，使用：

```bash
npm run data:export -- --csv-dir="D:\postcard-csv"
```

`--csv-dir` 會遞迴尋找各國子資料夾中的 `portals.csv`。台灣資料夾若同時存在 `portals_filtered.csv`，會以它作為唯一正式來源並忽略同層的 `portals.csv`；其他國家的 filtered 檔、JSONL、快取與進度檔不會被加入。CSV 沒有 `country_code` 時，會依 `taiwan`、`japan`、`south_korea` 等資料夾名稱推斷。

也可以指定一個或多個 CSV；若只匯出單一國家，可一併指定國家代碼：

```bash
npm run data:export -- --csv="D:\postcard-csv\GB.csv" --countries=GB
```

CSV 模式會先使用專案現有的地理分類規則補上 `sub_region`，並從 Supabase 合併台灣、日本中 GUID 以 `manual_` 開頭的人工新增明信片。台灣、日本、韓國、馬來西亞、新加坡、希臘與冰島使用 GADM 多邊形判定；其餘國家維持專案既有的中心點分類規則。匯出器會按國家逐一處理並以 GUID 去重，也會略過空 GUID／名稱、越界座標與含無效 UTF-8 替代字元的紀錄；manifest 筆數因此就是前端能實際匯入的唯一有效筆數。若某筆人工資料已經手動加入 CSV，也不會重複輸出；Supabase 資料本身沒有 `sub_region` 時會在匯出階段補上。

人工資料查詢使用以下主鍵索引範圍，不會掃描完整 `postcards` 表：

```sql
guid >= 'manual_' AND guid < 'manual`'
```

若沒有提供 `--csv` 或 `--csv-dir`，則維持完整 Supabase 匯出模式：

```bash
npm run data:export -- --countries=TW,JP
```

輸出位於 `dist/postcard-data/`：每國一個 `*.ndjson.gz` 串流資料包，以及一份 `manifest.json`。完整 Supabase 匯出使用 GUID keyset pagination，不會因單次回傳筆數上限漏資料。

## 2. 上傳到 R2

將 `dist/postcard-data/` 內所有檔案上傳至同一個公開目錄。R2 必須允許網站來源的 `GET`，並建議設定：

- `manifest.json`: `Content-Type: application/json`
- `*.ndjson.gz`: `Content-Type: application/gzip`，不要另外設定 `Content-Encoding: gzip`
- CORS 的 `Access-Control-Allow-Origin` 包含正式網站域名

資料包本身已 gzip 壓縮。若 CDN 額外設定 `Content-Encoding: gzip`，瀏覽器可能自動解壓；前端雖能辨識這種回應，但下載進度無法再使用壓縮檔大小精確計算。

## 3. 設定網站

在建置環境設定：

```dotenv
NEXT_PUBLIC_POSTCARD_DATA_MANIFEST_URL=https://data.example.com/postcard-data/manifest.json
```

這是 `NEXT_PUBLIC_` 建置期變數，修改後需要重新建置網站。

## 4. 更新資料

重新執行匯出並覆蓋 R2 檔案。`manifest.json` 的 `version` 會使用完整匯出時間；使用者開啟「離線資料」時會看到更新提示。下載完成並核對筆數後才會寫入同步狀態；失敗會清除該次不完整資料並最多重試三次。

> gzip 串流不能從任意壓縮位元組安全續傳，因此目前採完整重試，不實作無法正確解壓的 Range 續傳。資料以 5,000 筆為一批寫入 IndexedDB，避免整包載入記憶體。
