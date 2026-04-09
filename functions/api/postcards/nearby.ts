// POST /api/postcards/nearby
// Proxy for Supabase RPC: nearby_postcards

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

  const { user_lat, user_lng, radius_m } = body;
  if (user_lat == null || user_lng == null || radius_m == null) {
    return errorResponse('Missing required fields: user_lat, user_lng, radius_m');
  }

  // 3. Call Supabase RPC
  const { url, key } = getSupabaseConfig(env);
  const { data, error, status } = await supabaseRpc(url, key, 'nearby_postcards', {
    user_lat,
    user_lng,
    radius_m,
  });

  if (error) {
    return errorResponse(`Supabase error: ${error}`, status);
  }

  return jsonResponse(data);
}
