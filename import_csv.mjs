import fs from 'fs';
import path from 'path';
import csv from 'csv-parser';
import { createClient } from '@supabase/supabase-js';
import * as turf from '@turf/helpers';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { pathToFileURL } from 'node:url';

// Setup Supabase Client by reading .env.local manually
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
  } catch {
    return {};
  }
}

const localEnv = loadEnv();
const SUPABASE_URL = localEnv.NEXT_PUBLIC_SUPABASE_URL || 'https://kisjsstuviuljervosuc.supabase.co';
const SUPABASE_KEY = localEnv.SUPABASE_SERVICE_ROLE_KEY;

let supabase;

const BATCH_SIZE = 1000;
let batch = [];
let totalImported = 0;

async function flushBatch(recordsToInsert, retryCount = 0) {
  if (recordsToInsert.length === 0) return;
  
  try {
    const { error } = await supabase.from('postcards').upsert(recordsToInsert, { onConflict: 'guid', ignoreDuplicates: true });
    if (error) {
      throw error;
    } else {
      totalImported += recordsToInsert.length;
      process.stdout.write(`\r✅ Processed so far: ${totalImported} records`);
    }
  } catch (err) {
    if (retryCount < 5) {
      console.warn(`\n⚠️ Batch error (${err.message}). Retrying in 2 seconds... (Attempt ${retryCount + 1}/5)`);
      await new Promise(res => setTimeout(res, 2000 * (retryCount + 1))); // exponential wait
      await flushBatch(recordsToInsert, retryCount + 1);
    } else {
      console.error(`\n❌ Failed permanently after 5 retries. Error: ${err.message}`);
    }
  }
}

const REGION_CENTERS = {
  TW: [['基隆市',25.1375,121.750],['台北市',25.035,121.535],['新北市',25.035,121.645],['桃園市',24.890,121.250],['新竹市',24.785,120.945],['新竹縣',24.700,121.100],['苗栗縣',24.485,120.890],['台中市',24.240,120.870],['彰化縣',23.975,120.465],['南投縣',23.795,120.895],['雲林縣',23.655,120.420],['嘉義市',23.470,120.435],['嘉義縣',23.425,120.500],['台南市',23.140,120.360],['高雄市',22.680,120.335],['屏東縣',22.550,120.520],['宜蘭縣',24.565,121.650],['花蓮縣',23.830,121.435],['台東縣',22.885,121.125],['澎湖縣',23.490,119.515],['金門縣',24.455,118.350],['連江縣',26.080,119.965]],
  JP: [['北海道',43.06,141.35],['青森県',40.82,140.74],['岩手県',39.70,141.15],['宮城県',38.27,140.87],['秋田県',39.72,140.10],['山形県',38.24,140.34],['福島県',37.75,140.47],['茨城県',36.34,140.45],['栃木県',36.57,139.88],['群馬県',36.39,139.06],['埼玉県',35.86,139.65],['千葉県',35.61,140.12],['東京都',35.68,139.69],['神奈川県',35.45,139.64],['新潟県',37.90,139.02],['富山県',36.70,137.21],['石川県',36.59,136.63],['福井県',35.85,136.22],['山梨県',35.66,138.57],['長野県',36.23,138.18],['岐阜県',35.39,136.72],['静岡県',34.98,138.38],['愛知県',35.18,136.91],['三重県',34.73,136.51],['滋賀県',35.00,136.11],['京都府',35.02,135.76],['大阪府',34.69,135.52],['兵庫県',34.69,135.18],['奈良県',34.69,135.83],['和歌山県',34.23,135.17],['鳥取県',35.50,134.24],['島根県',35.47,133.05],['岡山県',34.66,133.93],['広島県',34.40,132.46],['山口県',34.19,131.47],['徳島県',34.07,134.56],['香川県',34.34,134.04],['愛媛県',33.84,132.77],['高知県',33.56,133.53],['福岡県',33.61,130.42],['佐賀県',33.25,130.30],['長崎県',32.74,129.87],['熊本県',32.79,130.74],['大分県',33.24,131.61],['宮崎県',31.91,131.42],['鹿児島県',31.56,130.56],['沖縄県',26.34,127.80]],
  HK: [['香港島',22.25,114.185],['九龍',22.325,114.175],['新界',22.38,114.15],['澳門',22.175,113.56]],
  KR: [['서울특별시',37.566,126.978],['부산광역시',35.180,129.076],['대구광역시',35.872,128.602],['인천광역시',37.456,126.705],['광주광역시',35.160,126.852],['대전광역시',36.351,127.385],['울산광역시',35.540,129.311],['세종특별자치시',36.480,127.000],['경기도',37.275,127.009],['강원특별자치도',37.886,128.163],['충청북도',36.636,127.930],['충청남도',36.559,126.800],['전북특별자치도',35.716,127.153],['전라남도',34.816,126.463],['경상북도',36.248,128.870],['경상남도',35.460,128.213],['제주특별자치도',33.364,126.543]],
  MY: [['Kuala Lumpur',3.139,101.687],['Selangor',3.200,101.500],['Putrajaya',2.930,101.696],['Johor',1.800,103.400],['Penang',5.354,100.363],['Perak',4.590,101.090],['Melaka',2.190,102.250],['Negeri Sembilan',2.730,102.050],['Pahang',3.810,103.330],['Kedah',6.120,100.370],['Kelantan',5.310,102.140],['Terengganu',5.310,103.130],['Perlis',6.440,100.200],['Sabah',5.980,116.070],['Sarawak',2.500,111.500],['Labuan',5.280,115.240]],
  SG: [['Central',1.30,103.84],['East',1.35,103.97],['North',1.44,103.80],['North-East',1.38,103.89],['West',1.34,103.69]],
  TH: [['กรุงเทพมหานคร',13.756,100.502],['ภาคกลาง',15.000,100.250],['ภาคเหนือ',18.500,99.400],['ภาคตะวันออกเฉียงเหนือ',16.250,103.600],['ภาคตะวันออก',13.250,101.850],['ภาคตะวันตก',14.750,99.000],['ภาคใต้',8.750,100.250]],
  VN: [['Hà Nội',21.028,105.854],['Miền Bắc',21.000,105.500],['Miền Trung',16.047,108.200],['Tây Nguyên',13.250,108.100],['Thành phố Hồ Chí Minh',10.823,106.630],['Miền Nam',10.200,106.000]],
  EG: [['القاهرة الكبرى',30.044,31.236],['الدلتا',30.975,31.050],['الإسكندرية',31.200,29.919],['صعيد مصر',26.875,31.750],['قناة السويس',30.575,32.375],['سيناء',29.500,33.600],['الصحراء الغربية',26.750,27.750]],
  GR: [['Attica',37.080,23.500],['Thessaly & Central Greece',39.060,22.905],['Macedonia & Thrace',40.830,24.170],['Epirus & Western Macedonia',39.945,21.100],['Peloponnese & Western Greece',38.145,21.410],['Aegean Islands',37.690,26.875],['Crete',35.250,24.910],['Mount Athos',40.280,24.195]],
  IS: [['Höfuðborgarsvæði',64.105,-21.645],['Suðurnes',63.940,-22.230],['Suðurland',64.135,-19.585],['Vesturland',64.905,-21.915],['Vestfirðir',65.715,-22.755],['Norðurlandvestra',65.470,-19.695],['Norðurlandeystra',65.485,-16.785],['Austurland',64.640,-14.710]],
  FI: [['Uusimaa',60.296,24.775],['Southwest Finland',60.410,22.461],['Satakunta',61.592,22.166],['Kanta-Häme',60.937,24.218],['Pirkanmaa',61.717,23.769],['Päijät-Häme',61.237,25.686],['Kymenlaakso',60.782,27.021],['South Karelia',61.266,28.550],['South Savo',61.903,27.960],['North Savo',63.145,27.571],['North Karelia',62.802,29.971],['Central Finland',62.531,25.398],['South Ostrobothnia',62.738,23.057],['Ostrobothnia',62.941,22.174],['Central Ostrobothnia',63.647,23.909],['North Ostrobothnia',64.958,26.820],['Kainuu',64.595,28.424],['Lapland',67.821,25.294],['Åland',60.200,20.317]],
  BR: [['聖保羅州',-22.0,-48.5],['里約熱內盧州',-22.0,-42.5],['巴拉那州',-24.5,-51.5]],
  GB: [['London',51.5,-0.1],['England',52.8,-1.8],['Scotland',56.5,-4.2],['Wales',52.3,-3.8],['Northern Ireland',54.6,-6.5]],
};

const geojsonCache = {};

function loadGeojsonCache() {
  const cacheDir = path.join(process.cwd(), '.geojson_cache');
  if (!fs.existsSync(cacheDir)) return;
  
  const files = {
    'TW': { file: 'gadm41_TWN_2.json', nameProp: 'NL_NAME_2', fbProp: 'NAME_2' },
    'JP': { file: 'gadm41_JPN_1.json', nameProp: 'NL_NAME_1', fbProp: 'NAME_1' },
    'KR': { file: 'gadm41_KOR_1.json', nameProp: 'NL_NAME_1', fbProp: 'NAME_1' },
    'MY': { file: 'gadm41_MYS_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
    'SG': { file: 'gadm41_SGP_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
    'GR': { file: 'gadm41_GRC_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
    'IS': { file: 'gadm41_ISL_1.json', nameProp: 'NAME_1', fbProp: 'NAME_1' },
    'FI': { file: 'gadm41_FIN_2.json', nameProp: 'NAME_2', fbProp: 'NAME_2' }
  };
  
  for (const [cc, info] of Object.entries(files)) {
    const fPath = path.join(cacheDir, info.file);
    if (fs.existsSync(fPath)) {
      try {
        geojsonCache[cc] = {
          features: JSON.parse(fs.readFileSync(fPath, 'utf8')).features,
          ...info
        };
      } catch {
        console.warn(`Failed to parse ${fPath}`);
      }
    }
  }
}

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
  // Finland GADM level 2 → current region names
  'NorthKarelia': 'North Karelia',
  'NorthSavonia': 'North Savo',
  'PäijänneTavastia': 'Päijät-Häme',
  'SouthernSavonia': 'South Savo',
  'NorthernOstrobothnia': 'North Ostrobothnia',
  'EasternUusimaa': 'Uusimaa',
  'SouthKarelia': 'South Karelia',
  'CentralFinland': 'Central Finland',
  'CentralOstrobothnia': 'Central Ostrobothnia',
  'FinlandProper': 'Southwest Finland',
  'SouthernOstrobothnia': 'South Ostrobothnia',
  'TavastiaProper': 'Kanta-Häme',
};

loadGeojsonCache();

export function classifySubRegion(countryCode, lat, lng) {
  if (isNaN(lat) || isNaN(lng)) return null;

  // 1. 優先使用 GeoJSON 精確多邊形判斷 (如果本機有快取檔案)
  if (geojsonCache[countryCode]) {
    const pt = turf.point([lng, lat]);
    const info = geojsonCache[countryCode];
    for (const f of info.features) {
      if (booleanPointInPolygon(pt, f)) {
        let rawName = f.properties[info.nameProp] || f.properties[info.fbProp];
        if (rawName && rawName.includes('|')) rawName = rawName.split('|')[0];
        return NAME_MAP[rawName] || rawName;
      }
    }
  }

  // 2. Fallback: 距離最近中心點 (各國預設)
  const centers = REGION_CENTERS[countryCode];
  if (!centers) return null;
  let best = null, minDist = Infinity;
  for (const [name, clat, clng] of centers) {
    const d = (lat - clat) ** 2 + (lng - clng) ** 2;
    if (d < minDist) { minDist = d; best = name; }
  }
  return best;
}

async function runImport() {
  if (!SUPABASE_KEY) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY in .env.local.');
  }
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
  console.log("🚀 Starting data import...");
  
  const readStream = fs.createReadStream('portals.csv').pipe(csv({
    mapHeaders: ({ header }) => header.trim().replace(/^[\u200B\u200C\u200D\u200E\u200F\uFEFF]/,"")
  }));

  for await (const row of readStream) {
    const lat = parseFloat(row.latitude);
    const lng = parseFloat(row.longitude);
    if (isNaN(lat) || isNaN(lng)) continue; // 跳過沒有合法座標的錯誤行

    const cc = row.country_code || 'JP';
    batch.push({
      guid: row.guid,
      name: row.name,
      latitude: lat,
      longitude: lng,
      image_url: row.image_url,
      country_code: cc,
      sub_region: classifySubRegion(cc, lat, lng),
    });

    if (batch.length >= BATCH_SIZE) {
      // Pause the stream while we upload a batch
      readStream.pause();
      const currentBatch = [...batch];
      batch = [];
      await flushBatch(currentBatch);
      
      // 給伺服器短暫的喘息時間（延遲 100 毫秒），避免大量連線把 Supabase 撐爆
      await new Promise(res => setTimeout(res, 100));
      
      readStream.resume();
    }
  }

  // Flush any remaining records
  if (batch.length > 0) {
    const currentBatch = [...batch];
    batch = [];
    await flushBatch(currentBatch);
  }

  console.log(`\n🎉 Import Complete! Total imported/checked: ${totalImported}`);
  
  // 加上資料庫最佳化的溫馨提醒
  console.log(`\n===============================================================`);
  console.log(`⚠️ 強烈建議：因為剛剛大量匯入了全新的資料，資料庫的「大腦」目前可能還沒反應過來！`);
  console.log(`👉 請務必立刻前往 Supabase SQL Editor 執行以下指命：`);
  console.log(`   VACUUM ANALYZE public.postcards;`);
  console.log(`這能讓資料庫瞬間掌握新國家的資料分佈，確保您的地圖網站依然保持 0.1 秒的光速讀取！`);
  console.log(`===============================================================\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runImport().catch((error) => {
    console.error(`❌ Import failed: ${error.message}`);
    process.exitCode = 1;
  });
}
