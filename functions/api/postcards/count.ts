// GET /api/postcards/count
// Proxy for Supabase REST: postcards count

import { handleOptions, jsonResponse, errorResponse, requireTurnstile, getSupabaseConfig, supabaseHeaders } from '../_shared';

export async function onRequestOptions() {
  return handleOptions();
}

export async function onRequestGet(context: any) {
  const { request, env } = context;

  // 1. Verify Turnstile (token from query param for GET requests)
  const blocked = await requireTurnstile(request, env);
  if (blocked) return blocked;

  // 2. Query Supabase REST with HEAD + count
  const { url, key } = getSupabaseConfig(env);

  try {
    const res = await fetch(`${url}/rest/v1/postcards?select=*`, {
      method: 'HEAD',
      headers: {
        ...supabaseHeaders(key),
        'Prefer': 'count=exact',
      },
    });

    const count = res.headers.get('content-range');
    // content-range format: "0-24/1234" or "*/1234"
    let total = 0;
    if (count) {
      const match = count.match(/\/(\d+)/);
      if (match) total = parseInt(match[1], 10);
    }

    return jsonResponse({ count: total });
  } catch (e) {
    return errorResponse(`Fetch error: ${e}`, 500);
  }
}
