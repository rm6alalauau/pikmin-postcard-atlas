// POST /api/wishlists/add
// Add a postcard to the user's wishlist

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
  const isPublic = body.is_public ?? true;

  if (!guid || !userId) {
    return errorResponse('Missing required fields: postcard_guid, user_id');
  }

  const { url, key } = getSupabaseConfig(env);

  try {
    const res = await fetch(`${url}/rest/v1/wishlists`, {
      method: 'POST',
      headers: {
        ...supabaseHeaders(key),
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({
        user_id: userId,
        postcard_guid: guid,
        is_public: isPublic,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      // Unique constraint violation = already in wishlist
      if (res.status === 409) {
        return jsonResponse({ already_exists: true });
      }
      return errorResponse(`Supabase error: ${errText}`, res.status);
    }

    return jsonResponse({ success: true });
  } catch (e) {
    return errorResponse(`Fetch error: ${e}`, 500);
  }
}
