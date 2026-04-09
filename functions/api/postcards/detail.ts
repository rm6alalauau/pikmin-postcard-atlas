// POST /api/postcards/detail
// Proxy for Supabase REST: fetch single postcard by GUID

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

  const guid = body.guid;
  if (!guid || typeof guid !== 'string') {
    return errorResponse('Missing required field: guid');
  }

  // 3. Query Supabase REST
  const { url, key } = getSupabaseConfig(env);
  const queryParams = new URLSearchParams({
    select: '*',
    guid: `eq.${guid}`,
  });

  try {
    const res = await fetch(`${url}/rest/v1/postcards?${queryParams}`, {
      method: 'GET',
      headers: {
        ...supabaseHeaders(key),
        'Accept': 'application/vnd.pgrst.object+json',
      },
    });

    if (!res.ok) {
      if (res.status === 406) {
        // No row found
        return jsonResponse(null);
      }
      const errText = await res.text();
      return errorResponse(`Supabase error: ${errText}`, res.status);
    }

    const data = await res.json();
    return jsonResponse(data);
  } catch (e) {
    return errorResponse(`Fetch error: ${e}`, 500);
  }
}
