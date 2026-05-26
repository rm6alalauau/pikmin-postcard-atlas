// POST /api/wishlists/count
// Get the public wishlist count for a specific postcard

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
  const userId = body.user_id; // optional: to check if current user already wishlisted

  if (!guid) {
    return errorResponse('Missing required field: postcard_guid');
  }

  const { url, key } = getSupabaseConfig(env);

  try {
    // Count public wishlists for this postcard
    const countParams = new URLSearchParams({
      postcard_guid: `eq.${guid}`,
      is_public: 'eq.true',
      select: 'id',
    });

    const countRes = await fetch(`${url}/rest/v1/wishlists?${countParams}`, {
      method: 'HEAD',
      headers: {
        ...supabaseHeaders(key),
        'Prefer': 'count=exact',
      },
    });

    let count = 0;
    const range = countRes.headers.get('Content-Range');
    if (range) {
      const match = range.match(/\/(\d+)$/);
      if (match) count = parseInt(match[1], 10);
    }

    // If userId provided, check if current user has this in their wishlist
    let userWishlisted = false;
    if (userId) {
      const userParams = new URLSearchParams({
        postcard_guid: `eq.${guid}`,
        user_id: `eq.${userId}`,
        select: 'id,is_public',
      });

      const userRes = await fetch(`${url}/rest/v1/wishlists?${userParams}`, {
        method: 'GET',
        headers: supabaseHeaders(key),
      });

      if (userRes.ok) {
        const userData = await userRes.json();
        userWishlisted = Array.isArray(userData) && userData.length > 0;
      }
    }

    return jsonResponse({ count, user_wishlisted: userWishlisted });
  } catch (e) {
    return errorResponse(`Fetch error: ${e}`, 500);
  }
}
