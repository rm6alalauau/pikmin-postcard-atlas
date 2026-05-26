/**
 * ============================================================
 * 🌍 全國家 sub_region 100% 精確校正腳本
 * ============================================================
 * 
 * 使用方式:
 *   node fix_all_regions.mjs          ← 跑所有有 GeoJSON 的國家
 *   node fix_all_regions.mjs MY       ← 只跑馬來西亞
 *   node fix_all_regions.mjs TW JP    ← 只跑台灣和日本
 * 
 * 特點:
 *   - 每次只取 500 筆，不會 timeout
 *   - 逐筆比對 Point-in-Polygon，不會漏掉任何一筆
 *   - 每 500 筆更新一次進度，可以隨時 Ctrl+C 中斷，已修正的不會回滾
 *   - 最後會輸出完整統計報告
 * ============================================================
 */

import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import * as turf from '@turf/helpers';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';

// ─── 環境變數 ───
function loadEnv() {
  try {
    const envContent = fs.readFileSync('.env.local', 'utf8');
    const env = {};
    envContent.split('\n').forEach(line => {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) env[match[1]] = match[2].trim();
    });
    return env;
  } catch (e) {
    return {};
  }
}

const localEnv = loadEnv();
const supabase = createClient(
  localEnv.NEXT_PUBLIC_SUPABASE_URL,
  localEnv.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// ─── GADM GeoJSON 設定 ───
const GADM_CONFIG = {
  TW: { url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_TWN_2.json', file: 'gadm41_TWN_2.json', nameProp: 'NL_NAME_2', fbProp: 'NAME_2' },
  JP: { url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_JPN_1.json', file: 'gadm41_JPN_1.json', nameProp: 'NL_NAME_1', fbProp: 'NAME_1' },
  KR: { url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_KOR_1.json', file: 'gadm41_KOR_1.json', nameProp: 'NL_NAME_1', fbProp: 'NAME_1' },
  MY: { url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_MYS_1.json', file: 'gadm41_MYS_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
  SG: { url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_SGP_1.json', file: 'gadm41_SGP_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
  GR: { url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_GRC_1.json', file: 'gadm41_GRC_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
  IS: { url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_ISL_1.json', file: 'gadm41_ISL_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
};

// ─── GADM 名稱 → 我們系統名稱的映射表 ───
const NAME_MAP = {
  // 台灣
  '台中': '台中市',
  '台南': '台南市',
  '馬祖列島': '連江縣',
  // 馬來西亞
  'KualaLumpur': 'Kuala Lumpur',
  'PulauPinang': 'Penang',
  'NegeriSembilan': 'Negeri Sembilan',
  'Trengganu': 'Terengganu',
  // 韓國 (NAME_1 英文 → 我們的韓文)
  'Seoul': '서울특별시',
  'Busan': '부산광역시',
  'Daegu': '대구광역시',
  'Incheon': '인천광역시',
  'Gwangju': '광주광역시',
  'Daejeon': '대전광역시',
  'Ulsan': '울산광역시',
  'Sejong': '세종특별자치시',
  'Gyeonggi-do': '경기도',
  'Gangwon-do': '강원특별자치도',
  'Chungcheongbuk-do': '충청북도',
  'Chungcheongnam-do': '충청남도',
  'Jeollabuk-do': '전북특별자치도',
  'Jeollanam-do': '전라남도',
  'Gyeongsangbuk-do': '경상북도',
  'Gyeongsangnam-do': '경상남도',
  'Jeju': '제주특별자치도',
  // 韓國 (NL_NAME 韓文舊名/錯誤名 → 我們的韓文)
  '대전광역시(大田廣域市': '대전광역시',
  '강원도': '강원특별자치도',
  '전라북도': '전북특별자치도',
  // 希臘 (GADM 名稱有拼寫問題)
  'Aegean': 'Aegean Islands',
  'Athos': 'Mount Athos',
  'EpirusandWesternMacedonia': 'Epirus & Western Macedonia',
  'MacedoniaandThrace': 'Macedonia & Thrace',
  'Peloponnese,WesternGreeceand': 'Peloponnese & Western Greece',
  'ThessalyandCentralGreece': 'Thessaly & Central Greece',
};

// ─── GeoJSON 下載/快取 ───
async function loadGeoJson(config) {
  const cacheDir = path.join(process.cwd(), '.geojson_cache');
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir);

  const filePath = path.join(cacheDir, config.file);
  if (fs.existsSync(filePath)) {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  console.log(`  ⬇️  下載中: ${config.url}`);
  const res = await fetch(config.url);
  if (!res.ok) throw new Error(`Failed: ${res.status}`);
  const data = await res.json();
  fs.writeFileSync(filePath, JSON.stringify(data));
  console.log(`  ✅ 已快取: ${filePath}`);
  return data;
}

// ─── 核心：逐頁掃描 + 即時修正 ───
async function fixCountry(countryCode) {
  const config = GADM_CONFIG[countryCode];
  const geojson = await loadGeoJson(config);
  const features = geojson.features;

  const PAGE_SIZE = 500;
  let from = 0;
  let totalChecked = 0;
  let totalFixed = 0;
  let totalOutside = 0;
  let totalCorrect = 0;
  let consecutiveEmpty = 0; // 連續空頁計數，用來判斷是否真的讀完了

  const startTime = Date.now();

  while (true) {
    // 每次取一小頁
    const { data: rows, error } = await supabase
      .from('postcards')
      .select('guid, latitude, longitude, sub_region')
      .eq('country_code', countryCode)
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      console.error(`\n  ❌ 查詢錯誤 (offset ${from}):`, error.message);
      console.log(`  ⏳ 等待 3 秒後重試...`);
      await new Promise(r => setTimeout(r, 3000));
      continue; // 重試同一頁
    }

    if (rows.length === 0) {
      consecutiveEmpty++;
      if (consecutiveEmpty >= 3) break; // 連續 3 次空頁才停止，避免中間有空洞
      from += PAGE_SIZE;
      continue;
    }
    consecutiveEmpty = 0;

    // 逐筆比對
    const updates = [];
    for (const pc of rows) {
      const pt = turf.point([pc.longitude, pc.latitude]);
      let matched = false;

      for (const f of features) {
        if (booleanPointInPolygon(pt, f)) {
          let rawName = f.properties[config.nameProp] || f.properties[config.fbProp];
          if (rawName && rawName.includes('|')) rawName = rawName.split('|')[0];
          const correctName = NAME_MAP[rawName] || rawName;

          if (pc.sub_region !== correctName) {
            updates.push({ guid: pc.guid, sub_region: correctName });
          } else {
            totalCorrect++;
          }
          matched = true;
          break;
        }
      }
      if (!matched) totalOutside++;
    }

    // 批次更新（每次最多 50 並行）
    if (updates.length > 0) {
      for (let i = 0; i < updates.length; i += 50) {
        const batch = updates.slice(i, i + 50);
        await Promise.all(batch.map(u =>
          supabase.from('postcards').update({ sub_region: u.sub_region }).eq('guid', u.guid)
        ));
      }
      totalFixed += updates.length;
    }

    totalChecked += rows.length;
    from += PAGE_SIZE;

    // 進度顯示
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
    process.stdout.write(
      `\r  [${countryCode}] 已檢查: ${totalChecked} | ✅ 正確: ${totalCorrect} | 🔧 修正: ${totalFixed} | 🌊 海上: ${totalOutside} | ⏱️ ${elapsed}s`
    );
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n  ────────────────────────────────────────`);
  console.log(`  📊 ${countryCode} 完成報告:`);
  console.log(`     總檢查: ${totalChecked}`);
  console.log(`     ✅ 已正確: ${totalCorrect}`);
  console.log(`     🔧 已修正: ${totalFixed}`);
  console.log(`     🌊 無匹配(海上等): ${totalOutside}`);
  console.log(`     ⏱️  耗時: ${elapsed} 秒`);
  console.log(`  ────────────────────────────────────────\n`);

  return { countryCode, totalChecked, totalCorrect, totalFixed, totalOutside, elapsed };
}

// ─── 主程式 ───
async function main() {
  console.log(`\n╔══════════════════════════════════════════════╗`);
  console.log(`║  🌍 全國家 sub_region 100% 精確校正工具     ║`);
  console.log(`╚══════════════════════════════════════════════╝\n`);

  // 決定要跑哪些國家
  const args = process.argv.slice(2).map(a => a.toUpperCase());
  const countries = args.length > 0
    ? args.filter(c => GADM_CONFIG[c])
    : Object.keys(GADM_CONFIG);

  if (countries.length === 0) {
    console.error('❌ 沒有有效的國家代碼。可用:', Object.keys(GADM_CONFIG).join(', '));
    process.exit(1);
  }

  console.log(`📋 將處理以下國家: ${countries.join(', ')}\n`);

  const results = [];

  for (const cc of countries) {
    console.log(`\n🌍 開始處理: ${cc}`);
    console.log(`  ────────────────────────────────────────`);
    const result = await fixCountry(cc);
    results.push(result);
  }

  // 最終總報告
  console.log(`\n╔══════════════════════════════════════════════╗`);
  console.log(`║  📊 全部完成！最終統計報告                    ║`);
  console.log(`╚══════════════════════════════════════════════╝\n`);

  let grandTotal = { checked: 0, correct: 0, fixed: 0, outside: 0 };
  for (const r of results) {
    console.log(`  ${r.countryCode}: 檢查 ${r.totalChecked} | 修正 ${r.totalFixed} | 耗時 ${r.elapsed}s`);
    grandTotal.checked += r.totalChecked;
    grandTotal.correct += r.totalCorrect;
    grandTotal.fixed += r.totalFixed;
    grandTotal.outside += r.totalOutside;
  }

  console.log(`\n  ═══════════════════════════════════════`);
  console.log(`  總計: 檢查 ${grandTotal.checked} | ✅ ${grandTotal.correct} | 🔧 ${grandTotal.fixed} | 🌊 ${grandTotal.outside}`);
  console.log(`  ═══════════════════════════════════════\n`);
  
  if (grandTotal.fixed === 0) {
    console.log(`  🎉 太棒了！所有資料都已經是 100% 正確的！`);
  } else {
    console.log(`  🎉 已修正 ${grandTotal.fixed} 筆資料！`);
  }
}

main();
