// POST /api/postcards/holders
// Proxy for Supabase REST: holders table query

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

  const guid = body.postcard_guid;
  if (!guid || typeof guid !== 'string') {
    return errorResponse('Missing required field: postcard_guid');
  }

  // 3. Query Supabase REST
  const { url, key } = getSupabaseConfig(env);
  const queryParams = new URLSearchParams({
    select: '*',
    postcard_guid: `eq.${guid}`,
    is_active: 'eq.true',
    order: 'updated_at.desc',
  });

  try {
    const res = await fetch(`${url}/rest/v1/holders?${queryParams}`, {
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
