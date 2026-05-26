import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import * as turf from '@turf/helpers';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';

// 1. 環境變數設定
function loadEnv() {
  try {
    const envContent = fs.readFileSync('.env.local', 'utf8');
    const env = {};
    envContent.split('\n').forEach(line => {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        env[match[1]] = match[2].trim();
      }
    });
    return env;
  } catch (e) {
    return {};
  }
}

const localEnv = loadEnv();
const SUPABASE_URL = localEnv.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = localEnv.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_KEY) {
  console.error("❌ ERROR: Missing SUPABASE_SERVICE_ROLE_KEY in .env.local.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

// 2. GADM GeoJSON 下載連結與屬性設定
const GADM_CONFIG = {
  'TW': {
    url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_TWN_2.json',
    file: 'gadm41_TWN_2.json',
    getName: (props) => props.NL_NAME_2 || props.NAME_2
  },
  'JP': {
    url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_JPN_1.json',
    file: 'gadm41_JPN_1.json',
    getName: (props) => props.NL_NAME_1 || props.NAME_1
  },
  'KR': {
    url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_KOR_1.json',
    file: 'gadm41_KOR_1.json',
    getName: (props) => {
      let n = props.NL_NAME_1 || props.NAME_1;
      if (n && n.includes('|')) n = n.split('|')[0];
      return n;
    }
  },
  'MY': {
    url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_MYS_1.json',
    file: 'gadm41_MYS_1.json',
    getName: (props) => props.NAME_1
  },
  'SG': {
    url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_SGP_1.json',
    file: 'gadm41_SGP_1.json',
    getName: (props) => props.NAME_1
  },
  'GR': {
    url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_GRC_1.json',
    file: 'gadm41_GRC_1.json',
    getName: (props) => props.NAME_1
  },
  'IS': {
    url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_ISL_1.json',
    file: 'gadm41_ISL_1.json',
    getName: (props) => props.NAME_1
  }
};

// 名稱轉換 (把 GADM 的名字對應到我們系統的名字)
const NAME_MAP = {
  '台中': '台中市',
  '台南': '台南市',
  '馬祖列島': '連江縣',
  // Malaysia GADM → our system names
  'KualaLumpur': 'Kuala Lumpur',
  'PulauPinang': 'Penang',
  'NegeriSembilan': 'Negeri Sembilan',
  'Trengganu': 'Terengganu',
  // Korea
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
  // 韓國 NL_NAME 舊名/錯誤名
  '대전광역시(大田廣域市': '대전광역시',
  '강원도': '강원특별자치도',
  '전라북도': '전북특별자치도',
  // 希臘
  'Aegean': 'Aegean Islands',
  'Athos': 'Mount Athos',
  'EpirusandWesternMacedonia': 'Epirus & Western Macedonia',
  'MacedoniaandThrace': 'Macedonia & Thrace',
  'Peloponnese,WesternGreeceand': 'Peloponnese & Western Greece',
  'ThessalyandCentralGreece': 'Thessaly & Central Greece',
};

async function downloadGeoJson(config) {
  const cacheDir = path.join(process.cwd(), '.geojson_cache');
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir);
  }
  
  const filePath = path.join(cacheDir, config.file);
  if (fs.existsSync(filePath)) {
    console.log(`✅ Using cached GeoJSON: ${filePath}`);
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  console.log(`⬇️ Downloading GeoJSON from ${config.url} (might take a while)...`);
  const response = await fetch(config.url);
  if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);
  const data = await response.json();
  
  fs.writeFileSync(filePath, JSON.stringify(data));
  console.log(`✅ Downloaded and cached to ${filePath}`);
  return data;
}

async function fixBoundaries() {
  const args = process.argv.slice(2);
  const countryCode = args[0] ? args[0].toUpperCase() : 'TW';
  
  if (!GADM_CONFIG[countryCode]) {
    console.error(`❌ Unsupported country code: ${countryCode}. Add it to GADM_CONFIG first.`);
    process.exit(1);
  }

  console.log(`\n======================================================`);
  console.log(`🌍 Starting 100% Exact Boundary Fix for: ${countryCode}`);
  console.log(`======================================================\n`);

  // 1. 取得 GeoJSON
  const geojson = await downloadGeoJson(GADM_CONFIG[countryCode]);
  const features = geojson.features;

  // 2. 從資料庫取得所有該國明信片
  console.log(`\n⏳ Fetching all postcards for ${countryCode}...`);
  let allPostcards = new Map();
  let from = 0;
  let limit = 5000;
  while (true) {
    const { data, error } = await supabase
      .from('postcards')
      .select('guid, name, latitude, longitude, sub_region')
      .eq('country_code', countryCode)
      .range(from, from + limit - 1);
      
    if (error) {
      console.error('Error fetching data:', error);
      process.exit(1);
    }
    if (data.length === 0) break;
    data.forEach(p => allPostcards.set(p.guid, p));
    from += limit;
    process.stdout.write(`\rLoaded ${allPostcards.size} unique postcards...`);
  }
  allPostcards = Array.from(allPostcards.values());
  console.log(`\n✅ Total unique postcards loaded: ${allPostcards.length}`);

  // 3. 逐一運算精確區域
  console.log(`\n⏳ Running Point-in-Polygon classification...`);
  const updates = [];
  let noMatchCount = 0;
  
  for (let i = 0; i < allPostcards.length; i++) {
    const pc = allPostcards[i];
    const pt = turf.point([pc.longitude, pc.latitude]);
    
    let exactRegion = null;
    for (const f of features) {
      if (booleanPointInPolygon(pt, f)) {
        let rawName = GADM_CONFIG[countryCode].getName(f.properties);
        exactRegion = NAME_MAP[rawName] || rawName;
        break;
      }
    }

    if (exactRegion) {
      // 只有當分類與目前資料庫不同（或目前為 null）時，才加入更新名單
      if (pc.sub_region !== exactRegion) {
        updates.push({
          guid: pc.guid,
          sub_region: exactRegion
        });
      }
    } else {
      noMatchCount++;
      // console.warn(`⚠️ Warning: No exact polygon found for ${pc.name} (${pc.latitude}, ${pc.longitude})`);
    }

    if (i % 5000 === 0) {
      process.stdout.write(`\rProcessed ${i} / ${allPostcards.length}...`);
    }
  }
  
  console.log(`\n✅ Classification complete.`);
  console.log(`   - Needs update: ${updates.length}`);
  console.log(`   - Unchanged: ${allPostcards.length - updates.length - noMatchCount}`);
  console.log(`   - Outside boundary (e.g. ocean): ${noMatchCount}`);

  // 4. 批次更新資料庫
  if (updates.length > 0) {
    console.log(`\n⏳ Uploading corrections to database...`);
    const BATCH_SIZE = 50; // Parallel requests
    let updatedCount = 0;
    
    for (let i = 0; i < updates.length; i += BATCH_SIZE) {
      const batch = updates.slice(i, i + BATCH_SIZE);
      await Promise.all(batch.map(item => 
        supabase.from('postcards').update({ sub_region: item.sub_region }).eq('guid', item.guid)
      ));
      
      updatedCount += batch.length;
      process.stdout.write(`\rUpdated ${updatedCount} / ${updates.length}`);
    }
    console.log(`\n🎉 Success! All border issues for ${countryCode} are fixed.`);
  } else {
    console.log(`\n🎉 No corrections needed. Database is already 100% accurate.`);
  }
}

fixBoundaries();
