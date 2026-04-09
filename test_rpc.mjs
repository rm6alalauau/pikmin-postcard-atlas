import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  console.log('Testing get_random_postcards RPC...');
  const { data, error } = await supabase.rpc('get_random_postcards', {
    p_limit: 10,
    p_tag: null,
    p_min_lat: null,
    p_max_lat: null,
    p_min_lng: null,
    p_max_lng: null,
  });

  if (error) {
    console.error('RPC Error:', JSON.stringify(error, null, 2));
  } else {
    console.log(`Success! Fetched ${data?.length} rows.`);
  }
}

test();
