// =============================================
// Cloudflare Pages Middleware — Dynamic OG Meta Tags
// When a shared URL contains ?p=<guid>, injects the postcard's
// image and name into OG tags so social previews show the actual postcard.
// =============================================

import { decodePostcardSnapshot } from '../src/lib/sharedPostcard';
import {
  DEFAULT_POSTCARD_DATA_MANIFEST_URL,
  fetchPostcardFromLookup,
} from '../src/lib/postcardLookup';

interface PostcardOG {
  name: string;
  image_url: string;
  holder_count: number;
}

interface Env {
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_POSTCARD_DATA_MANIFEST_URL?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
  next: () => Promise<Response>;
}

function postcardOGCacheKey(guid: string): Request {
  return new Request(`https://og-cache.internal/postcards/${encodeURIComponent(guid)}`);
}

async function getCachedPostcardOG(guid: string): Promise<PostcardOG | null> {
  try {
    const cached = await caches.default.match(postcardOGCacheKey(guid));
    return cached ? await cached.json() : null;
  } catch {
    return null;
  }
}

async function cachePostcardOG(guid: string, postcard: PostcardOG): Promise<void> {
  try {
    await caches.default.put(
      postcardOGCacheKey(guid),
      new Response(JSON.stringify(postcard), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' },
      }),
    );
  } catch {
    // Cache writes are an optional optimization.
  }
}

/**
 * Fetch postcard metadata from the small activity catalog, with 24h edge cache.
 */
async function fetchPostcardOG(
  guid: string,
  env: Env
): Promise<PostcardOG | null> {
  // ── Edge cache (per-colo, 24h) ─────────────────────
  const cached = await getCachedPostcardOG(guid);
  if (cached) return cached;

  // ── Supabase REST ──────────────────────────────────
  const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return null;

  // Fetch postcard data + holder count in parallel
  const [postcardRes, holderRes] = await Promise.all([
    fetch(
      `${supabaseUrl}/rest/v1/postcard_activity_catalog?guid=eq.${encodeURIComponent(guid)}&select=name,image_url`,
      {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Accept': 'application/vnd.pgrst.object+json',
        },
      }
    ),
    fetch(
      `${supabaseUrl}/rest/v1/holders?postcard_guid=eq.${encodeURIComponent(guid)}&is_active=eq.true&select=id`,
      {
        method: 'HEAD',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Prefer': 'count=exact',
        },
      }
    ),
  ]);

  if (!postcardRes.ok) return null;

  const data = await postcardRes.json() as Partial<Pick<PostcardOG, 'name' | 'image_url'>>;
  if (!data.name || !data.image_url) return null;

  // Parse holder count from Content-Range header: "0-4/5" → 5
  let holderCount = 0;
  const range = holderRes.headers.get('Content-Range');
  if (range) {
    const match = range.match(/\/(\d+)$/);
    if (match) holderCount = parseInt(match[1], 10);
  }

  const postcard: PostcardOG = {
    name: data.name,
    image_url: data.image_url,
    holder_count: holderCount,
  };

  await cachePostcardOG(guid, postcard);

  return postcard;
}

async function resolvePostcardOG(
  guid: string,
  snapshot: ReturnType<typeof decodePostcardSnapshot>,
  env: Env,
): Promise<PostcardOG | null> {
  if (snapshot) {
    return { name: snapshot.name, image_url: snapshot.image_url, holder_count: 0 };
  }

  const cached = await getCachedPostcardOG(guid);
  if (cached) return cached;

  try {
    const indexedPostcard = await fetchPostcardFromLookup(
      guid,
      env.NEXT_PUBLIC_POSTCARD_DATA_MANIFEST_URL || DEFAULT_POSTCARD_DATA_MANIFEST_URL,
    );
    if (indexedPostcard) {
      const postcard: PostcardOG = {
        name: indexedPostcard.name,
        image_url: indexedPostcard.image_url,
        holder_count: 0,
      };
      await cachePostcardOG(guid, postcard);
      return postcard;
    }
  } catch {
    // The activity catalog remains a fallback if the static index is unavailable.
  }
  return fetchPostcardOG(guid, env);
}

/**
 * Escape HTML special characters in attribute values.
 */
function escapeAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Known locale prefixes */
const LOCALES = ['zh-TW', 'en', 'ja', 'ko'];
const DEFAULT_LOCALE = 'zh-TW';
const SOCIAL_CRAWLER_USER_AGENT = /Discordbot|Twitterbot|facebookexternalhit|Facebot|LinkedInBot|Slackbot|TelegramBot|WhatsApp|Line\//i;

export async function onRequest(context: PagesContext) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // ── Only intercept explore pages with ?p= parameter ──
  const postcardGuid = url.searchParams.get('p');

  if (!postcardGuid || postcardGuid.length > 512 || !url.pathname.includes('/explore')) {
    return next();
  }

  // ── Handle legacy URLs without locale prefix ──
  // e.g. /explore?p=... or /explore/?p=... → redirect to /zh-TW/explore/?p=...
  const pathParts = url.pathname.replace(/^\//, '').replace(/\/$/, '').split('/');
  const hasLocale = LOCALES.includes(pathParts[0]);

  if (!hasLocale) {
    const redirectUrl = new URL(url);
    redirectUrl.pathname = `/${DEFAULT_LOCALE}/explore/`;
    return Response.redirect(redirectUrl.toString(), 302);
  }

  // Browsers hydrate the original static Next.js metadata. Only social preview
  // crawlers need rewritten OG tags; rewriting for users causes a hydration mismatch.
  if (!SOCIAL_CRAWLER_USER_AGENT.test(request.headers.get('User-Agent') || '')) {
    return next();
  }

  // ── Fetch original static page + postcard data in parallel ──
  const sharedSnapshot = decodePostcardSnapshot(
    url.searchParams.get('s'),
    postcardGuid,
  );
  const [response, postcard] = await Promise.all([
    next(),
    resolvePostcardOG(postcardGuid, sharedSnapshot, env),
  ]);

  // If postcard not found or response isn't HTML, return original
  const contentType = response.headers.get('Content-Type') || '';
  if (!postcard || !contentType.includes('text/html')) {
    return response;
  }

  // ── Build OG values ──
  const ogTitle = escapeAttr(`${postcard.name} | Pikmin Postcard Atlas`);
  const holderText = postcard.holder_count > 0
    ? ` · ${postcard.holder_count} holders`
    : '';
  const ogDesc = escapeAttr(`${postcard.name}${holderText}`);
  const ogImage = escapeAttr(postcard.image_url);
  const ogUrl = escapeAttr(`https://pikmin-atlas.com${url.pathname}${url.search}`);

  // ── HTMLRewriter: modify existing tags + append new ones ──
  return new HTMLRewriter()
    // Update existing OG meta tags
    .on('meta[property="og:title"]', {
      element(el) { el.setAttribute('content', ogTitle); },
    })
    .on('meta[property="og:description"]', {
      element(el) { el.setAttribute('content', ogDesc); },
    })
    .on('meta[property="og:url"]', {
      element(el) { el.setAttribute('content', ogUrl); },
    })
    // Update standard meta description
    .on('meta[name="description"]', {
      element(el) { el.setAttribute('content', ogDesc); },
    })
    .on('meta[name="twitter:card"]', {
      element(el) { el.setAttribute('content', 'summary_large_image'); },
    })
    .on('meta[name="twitter:title"]', {
      element(el) { el.setAttribute('content', ogTitle); },
    })
    .on('meta[name="twitter:description"]', {
      element(el) { el.setAttribute('content', ogDesc); },
    })
    // Update <title> tag
    .on('title', {
      element(el) { el.setInnerContent(`${postcard.name} | Pikmin Postcard Atlas`); },
    })
    // Append og:image + Twitter card tags at end of <head>
    .on('head', {
      element(el) {
        el.append(`<meta property="og:image" content="${ogImage}" />`, { html: true });
        el.append(`<meta property="og:image:width" content="1200" />`, { html: true });
        el.append(`<meta property="og:image:height" content="630" />`, { html: true });
        el.append(`<meta name="twitter:image" content="${ogImage}" />`, { html: true });
      },
    })
    .transform(response);
}
