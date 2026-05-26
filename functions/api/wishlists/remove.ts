// POST /api/wishlists/remove
// Remove a postcard from the user's wishlist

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

  const guid = body.postcard_guid;
  const userId = body.user_id;

  if (!guid || !userId) {
    return errorResponse('Missing required fields: postcard_guid, user_id');
  }

  const { url, key } = getSupabaseConfig(env);
  const queryParams = new URLSearchParams({
    user_id: `eq.${userId}`,
    postcard_guid: `eq.${guid}`,
  });

  try {
    const res = await fetch(`${url}/rest/v1/wishlists?${queryParams}`, {
      method: 'DELETE',
      headers: supabaseHeaders(key),
    });

    if (!res.ok) {
      const errText = await res.text();
      return errorResponse(`Supabase error: ${errText}`, res.status);
    }

    return jsonResponse({ success: true });
  } catch (e) {
    return errorResponse(`Fetch error: ${e}`, 500);
  }
}
