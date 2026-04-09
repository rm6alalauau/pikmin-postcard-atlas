// POST /api/postcards/search
// Proxy for Supabase REST: postcards table text search

import { handleOptions, jsonResponse, errorResponse, requireTurnstile, getSupabaseConfig, supabaseHeaders } from '../_shared';

export async function onRequestOptions() {
  return handleOptions();
}

export async function onRequestPost(context: any) {
  const { request, env } = context;

  // 1. Verify Turnstile
  const blocked = await requireTurnstile(request, env);
  if (blocked) return blocked;

  // 2. Parse body
  let body: any;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Invalid JSON body');
  }

  const keyword = body.keyword;
  const limit = body.limit ?? 50;

  if (!keyword || typeof keyword !== 'string') {
    return errorResponse('Missing required field: keyword');
  }

  // 3. Query Supabase REST API with ilike filter
  const { url, key } = getSupabaseConfig(env);
  const queryParams = new URLSearchParams({
    select: 'guid,name,latitude,longitude,image_url,tags',
    name: `ilike.%${keyword}%`,
    order: 'name.asc',
    limit: String(limit),
  });

  try {
    const res = await fetch(`${url}/rest/v1/postcards?${queryParams}`, {
      method: 'GET',
      headers: supabaseHeaders(key),
    });

    if (!res.ok) {
      const errText = await res.text();
      return errorResponse(`Supabase error: ${errText}`, res.status);
    }

    const data = await res.json();
    return jsonResponse(data);
  } catch (e) {
    return errorResponse(`Fetch error: ${e}`, 500);
  }
}
