// GET /api/postcards/tags
// Proxy for Supabase REST: fetch all unique tags

import { handleOptions, jsonResponse, errorResponse, requireTurnstile, getSupabaseConfig, supabaseHeaders } from '../_shared';

export async function onRequestOptions() {
  return handleOptions();
}

export async function onRequestGet(context: any) {
  const { request, env } = context;

  // 1. Verify Turnstile
  const blocked = await requireTurnstile(request, env);
  if (blocked) return blocked;

  // 2. Query Supabase REST for all tags columns
  const { url, key } = getSupabaseConfig(env);

  try {
    const res = await fetch(`${url}/rest/v1/postcards?select=tags`, {
      method: 'GET',
      headers: supabaseHeaders(key),
    });

    if (!res.ok) {
      const errText = await res.text();
      return errorResponse(`Supabase error: ${errText}`, res.status);
    }

    const data = (await res.json()) as { tags: string[] | null }[];

    // Deduplicate and sort tags
    const tagSet = new Set<string>();
    data.forEach((row) => {
      (row.tags || []).forEach((t: string) => tagSet.add(t));
    });

    return jsonResponse(Array.from(tagSet).sort());
  } catch (e) {
    return errorResponse(`Fetch error: ${e}`, 500);
  }
}
