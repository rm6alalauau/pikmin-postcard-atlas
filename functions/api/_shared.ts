// =============================================
// Shared utilities for Cloudflare Pages Functions
// Turnstile verification (with caching), Supabase init, CORS
// =============================================

/** Standard CORS headers for API responses */
export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Turnstile-Token',
  'Content-Type': 'application/json',
};

/** Handle preflight OPTIONS requests */
export function handleOptions(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/** Create a JSON response with CORS headers */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: CORS_HEADERS });
}

/** Create an error response */
export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}



/**
 * Build Supabase REST API headers using the service-role key.
 */
export function supabaseHeaders(serviceRoleKey: string): Record<string, string> {
  return {
    'apikey': serviceRoleKey,
    'Authorization': `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Perform a Supabase REST API request through the proxy.
 */
export async function supabaseRest(
  supabaseUrl: string,
  serviceRoleKey: string,
  path: string,
  options?: { method?: string; body?: unknown; headers?: Record<string, string> }
): Promise<{ data: unknown; error: string | null; status: number }> {
  const url = `${supabaseUrl}/rest/v1/${path}`;
  const method = options?.method || 'GET';

  const headers: Record<string, string> = {
    ...supabaseHeaders(serviceRoleKey),
    ...options?.headers,
  };

  const fetchOptions: RequestInit = { method, headers };
  if (options?.body) {
    fetchOptions.body = JSON.stringify(options.body);
  }

  try {
    const res = await fetch(url, fetchOptions);
    const text = await res.text();

    if (!res.ok) {
      return { data: null, error: text, status: res.status };
    }

    try {
      return { data: JSON.parse(text), error: null, status: res.status };
    } catch {
      return { data: text, error: null, status: res.status };
    }
  } catch (e) {
    return { data: null, error: String(e), status: 500 };
  }
}

/**
 * Call a Supabase RPC function via REST API.
 */
export async function supabaseRpc(
  supabaseUrl: string,
  serviceRoleKey: string,
  functionName: string,
  params: Record<string, unknown>
): Promise<{ data: unknown; error: string | null; status: number }> {
  const url = `${supabaseUrl}/rest/v1/rpc/${functionName}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: supabaseHeaders(serviceRoleKey),
      body: JSON.stringify(params),
    });

    const text = await res.text();

    if (!res.ok) {
      return { data: null, error: text, status: res.status };
    }

    try {
      return { data: JSON.parse(text), error: null, status: res.status };
    } catch {
      return { data: text, error: null, status: res.status };
    }
  } catch (e) {
    return { data: null, error: String(e), status: 500 };
  }
}



/** Get Supabase config from env, with fallbacks for dev */
export function getSupabaseConfig(env: any): { url: string; key: string } {
  return {
    url: env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '',
    key: env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
  };
}
