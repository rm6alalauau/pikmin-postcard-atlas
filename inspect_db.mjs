import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectDb() {
  console.log('--- Database Inspection ---');
  
  // 1. Check total count
  const { count, error: countError } = await supabase
    .from('postcards')
    .select('*', { count: 'exact', head: true });
    
  if (countError) {
    console.error('Count error:', countError);
  } else {
    console.log(`Total postcards in DB: ${count}`);
  }

  // 2. Fetch a few samples to see if location is NULL
  const { data: samples, error: sampleError } = await supabase
    .from('postcards')
    .select('name, lat, lng, location')
    .limit(3);

  if (sampleError) {
    console.error('Sample error:', sampleError);
  } else {
    console.log('Sample postcards:');
    samples.forEach(s => {
      console.log(`- ${s.name}: (${s.lat}, ${s.lng}) | Location: ${s.location ? 'EXISTS' : 'NULL'}`);
    });
  }

  // 3. Test RPC with a known point from the sample
  if (samples && samples.length > 0) {
    const s = samples[0];
    console.log(`\nTesting nearby_postcards with sample point: ${s.name} (${s.lat}, ${s.lng})`);
    const { data: nearby, error: nearbyError } = await supabase.rpc('nearby_postcards', {
      user_lat: s.lat,
      user_lng: s.lng,
      radius_m: 5000
    });

    if (nearbyError) {
      console.error('RPC Error:', nearbyError);
    } else {
      console.log(`RPC Success! Found ${nearby.length} nearby postcards.`);
    }
  }
}

inspectDb();
