// POST /api/postcards/trending
// Proxy for Supabase RPC: get_trending_postcards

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
  const { data, error, status } = await supabaseRpc(url, key, 'get_trending_postcards', {
    p_limit: body.p_limit ?? 50,
  });

  if (error) {
    return errorResponse(`Supabase error: ${error}`, status);
  }

  return jsonResponse(data);
}
