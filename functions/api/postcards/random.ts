// POST /api/postcards/random
// Proxy for Supabase RPC: get_random_postcards

import { handleOptions, jsonResponse, errorResponse, requireTurnstile, getSupabaseConfig, supabaseRpc } from '../_shared';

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

  // 3. Call Supabase RPC
  const { url, key } = getSupabaseConfig(env);
  const { data, error, status } = await supabaseRpc(url, key, 'get_random_postcards', {
    p_limit: body.p_limit ?? 50,
    p_tag: body.p_tag ?? null,
    p_min_lat: body.p_min_lat ?? null,
    p_max_lat: body.p_max_lat ?? null,
    p_min_lng: body.p_min_lng ?? null,
    p_max_lng: body.p_max_lng ?? null,
  });

  if (error) {
    return errorResponse(`Supabase error: ${error}`, status);
  }

  return jsonResponse(data);
}
