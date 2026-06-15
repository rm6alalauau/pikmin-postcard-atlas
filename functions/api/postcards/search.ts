// POST /api/postcards/search
// Proxy for Supabase REST: postcards table text search

import { handleOptions, jsonResponse, errorResponse, getSupabaseConfig, supabaseHeaders } from '../_shared';

export async function onRequestOptions() {
  return handleOptions();
}

export async function onRequestPost(context: any) {
  const { request, env } = context;

  // 2. Parse body
  let body: any;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Invalid JSON body');
  }

  const keyword = body.keyword;
  const limit = body.limit ?? 50;

  if (!keyword || typeof keyword !== 'string') {
    return errorResponse('Missing required field: keyword');
  }

  // 3. Query Supabase REST API with ilike or exact filter
  const { url, key } = getSupabaseConfig(env);
  const exactMatch = body.exact_match === true;
  const safeKeyword = keyword.replace(/"/g, '""'); // 處理雙引號
  const orCondition = exactMatch 
    ? `(name.eq."${safeKeyword}",tags.cs.{"${safeKeyword}"})`
    : `(name.ilike."%${safeKeyword}%",tags.cs.{"${safeKeyword}"})`;

  const queryParams = new URLSearchParams({
    select: 'guid,name,latitude,longitude,image_url,tags',
    or: orCondition,
    order: 'name.asc',
    limit: String(limit),
  });

  if (body.p_country_code) queryParams.append('country_code', `eq.${body.p_country_code}`);
  if (body.p_min_lat !== undefined && body.p_min_lat !== null) queryParams.append('latitude', `gte.${body.p_min_lat}`);
  if (body.p_max_lat !== undefined && body.p_max_lat !== null) queryParams.append('latitude', `lte.${body.p_max_lat}`);
  if (body.p_min_lng !== undefined && body.p_min_lng !== null) queryParams.append('longitude', `gte.${body.p_min_lng}`);
  if (body.p_max_lng !== undefined && body.p_max_lng !== null) queryParams.append('longitude', `lte.${body.p_max_lng}`);

  try {
    const res = await fetch(`${url}/rest/v1/postcards?${queryParams}`, {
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
