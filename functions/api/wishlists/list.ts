// POST /api/wishlists/list
// Get the user's full wishlist with postcard details

import { handleOptions, jsonResponse, errorResponse, getSupabaseConfig, supabaseHeaders } from '../_shared';

export async function onRequestOptions() {
  return handleOptions();
}

export async function onRequestPost(context: any) {
  const { request, env } = context;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Invalid JSON body');
  }

  const userId = body.user_id;
  if (!userId) {
    return errorResponse('Missing required field: user_id');
  }

  const { url, key } = getSupabaseConfig(env);
  const queryParams = new URLSearchParams({
    select: 'postcard_guid,is_public,created_at,postcards(guid,name,image_url,tags,latitude,longitude)',
    user_id: `eq.${userId}`,
    order: 'created_at.desc',
  });

  try {
    const res = await fetch(`${url}/rest/v1/wishlists?${queryParams}`, {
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
