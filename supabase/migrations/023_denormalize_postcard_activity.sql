-- =============================================
-- 023: Detach community activity from postcards
--
-- This migration intentionally keeps public.postcards in place. It copies the
-- postcard snapshot needed by each community feature into the activity tables,
-- rewrites trending to use those snapshots, and preserves the small sets of
-- manual postcards and community-managed tags. Drop postcards only after the
-- new application version has been verified in production.
-- =============================================

BEGIN;

-- 1. Store a complete postcard snapshot with every holder/wishlist interaction.
ALTER TABLE public.holders
  ADD COLUMN IF NOT EXISTS postcard_name text,
  ADD COLUMN IF NOT EXISTS postcard_latitude double precision,
  ADD COLUMN IF NOT EXISTS postcard_longitude double precision,
  ADD COLUMN IF NOT EXISTS postcard_image_url text,
  ADD COLUMN IF NOT EXISTS postcard_tags text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS postcard_country_code text,
  ADD COLUMN IF NOT EXISTS postcard_sub_region text;

ALTER TABLE public.wishlists
  ADD COLUMN IF NOT EXISTS postcard_name text,
  ADD COLUMN IF NOT EXISTS postcard_latitude double precision,
  ADD COLUMN IF NOT EXISTS postcard_longitude double precision,
  ADD COLUMN IF NOT EXISTS postcard_image_url text,
  ADD COLUMN IF NOT EXISTS postcard_tags text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS postcard_country_code text,
  ADD COLUMN IF NOT EXISTS postcard_sub_region text;

ALTER TABLE public.tag_reports
  ADD COLUMN IF NOT EXISTS postcard_name text,
  ADD COLUMN IF NOT EXISTS postcard_latitude double precision,
  ADD COLUMN IF NOT EXISTS postcard_longitude double precision,
  ADD COLUMN IF NOT EXISTS postcard_image_url text,
  ADD COLUMN IF NOT EXISTS postcard_tags text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS postcard_country_code text,
  ADD COLUMN IF NOT EXISTS postcard_sub_region text;

UPDATE public.holders AS h
SET postcard_name = COALESCE(h.postcard_name, p.name),
    postcard_latitude = COALESCE(h.postcard_latitude, p.latitude),
    postcard_longitude = COALESCE(h.postcard_longitude, p.longitude),
    postcard_image_url = COALESCE(h.postcard_image_url, p.image_url, ''),
    postcard_tags = CASE
      WHEN COALESCE(cardinality(h.postcard_tags), 0) = 0 THEN COALESCE(p.tags, '{}')
      ELSE h.postcard_tags
    END,
    postcard_country_code = COALESCE(h.postcard_country_code, p.country_code),
    postcard_sub_region = COALESCE(h.postcard_sub_region, p.sub_region)
FROM public.postcards AS p
WHERE p.guid = h.postcard_guid;

UPDATE public.wishlists AS w
SET postcard_name = COALESCE(w.postcard_name, p.name),
    postcard_latitude = COALESCE(w.postcard_latitude, p.latitude),
    postcard_longitude = COALESCE(w.postcard_longitude, p.longitude),
    postcard_image_url = COALESCE(w.postcard_image_url, p.image_url, ''),
    postcard_tags = CASE
      WHEN COALESCE(cardinality(w.postcard_tags), 0) = 0 THEN COALESCE(p.tags, '{}')
      ELSE w.postcard_tags
    END,
    postcard_country_code = COALESCE(w.postcard_country_code, p.country_code),
    postcard_sub_region = COALESCE(w.postcard_sub_region, p.sub_region)
FROM public.postcards AS p
WHERE p.guid = w.postcard_guid;

UPDATE public.tag_reports AS r
SET postcard_name = COALESCE(r.postcard_name, p.name),
    postcard_latitude = COALESCE(r.postcard_latitude, p.latitude),
    postcard_longitude = COALESCE(r.postcard_longitude, p.longitude),
    postcard_image_url = COALESCE(r.postcard_image_url, p.image_url, ''),
    postcard_tags = CASE
      WHEN COALESCE(cardinality(r.postcard_tags), 0) = 0 THEN COALESCE(p.tags, '{}')
      ELSE r.postcard_tags
    END,
    postcard_country_code = COALESCE(r.postcard_country_code, p.country_code),
    postcard_sub_region = COALESCE(r.postcard_sub_region, p.sub_region)
FROM public.postcards AS p
WHERE p.guid = r.postcard_guid;

CREATE INDEX IF NOT EXISTS idx_holders_postcard_country
  ON public.holders(postcard_country_code, postcard_sub_region)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_wishlists_postcard_country
  ON public.wishlists(postcard_country_code, postcard_sub_region)
  WHERE is_public = true;

-- Let users read every one of their own holder rows, including inactive or old
-- records, while preserving the existing public three-month visibility rule.
DROP POLICY IF EXISTS holders_select ON public.holders;
CREATE POLICY holders_select ON public.holders
  FOR SELECT TO anon, authenticated
  USING (
    auth.uid() = user_id
    OR (is_active = true AND updated_at > NOW() - INTERVAL '3 months')
  );

-- 2. Preserve manual postcards independently of the large source table.
CREATE TABLE IF NOT EXISTS public.manual_postcards (
  guid text PRIMARY KEY,
  name text NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  image_url text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}',
  country_code text NOT NULL,
  sub_region text,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

INSERT INTO public.manual_postcards (
  guid, name, latitude, longitude, image_url, tags, country_code, sub_region
)
SELECT
  p.guid,
  p.name,
  p.latitude,
  p.longitude,
  COALESCE(p.image_url, ''),
  COALESCE(p.tags, '{}'),
  p.country_code,
  p.sub_region
FROM public.postcards AS p
WHERE left(p.guid, 7) = 'manual_'
ON CONFLICT (guid) DO UPDATE
SET name = EXCLUDED.name,
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude,
    image_url = EXCLUDED.image_url,
    tags = EXCLUDED.tags,
    country_code = EXCLUDED.country_code,
    sub_region = EXCLUDED.sub_region,
    updated_at = NOW();

ALTER TABLE public.manual_postcards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.manual_postcards FROM anon, authenticated;
GRANT ALL ON public.manual_postcards TO service_role;

-- 3. Preserve community-managed tags without copying the whole postcard table.
CREATE TABLE IF NOT EXISTS public.postcard_tag_data (
  postcard_guid text PRIMARY KEY,
  postcard_name text NOT NULL,
  postcard_latitude double precision NOT NULL,
  postcard_longitude double precision NOT NULL,
  postcard_image_url text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}',
  postcard_country_code text,
  postcard_sub_region text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

INSERT INTO public.postcard_tag_data (
  postcard_guid,
  postcard_name,
  postcard_latitude,
  postcard_longitude,
  postcard_image_url,
  tags,
  postcard_country_code,
  postcard_sub_region
)
SELECT
  p.guid,
  p.name,
  p.latitude,
  p.longitude,
  COALESCE(p.image_url, ''),
  COALESCE(p.tags, '{}'),
  p.country_code,
  p.sub_region
FROM public.postcards AS p
WHERE COALESCE(cardinality(p.tags), 0) > 0
ON CONFLICT (postcard_guid) DO UPDATE
SET postcard_name = EXCLUDED.postcard_name,
    postcard_latitude = EXCLUDED.postcard_latitude,
    postcard_longitude = EXCLUDED.postcard_longitude,
    postcard_image_url = EXCLUDED.postcard_image_url,
    tags = EXCLUDED.tags,
    postcard_country_code = EXCLUDED.postcard_country_code,
    postcard_sub_region = EXCLUDED.postcard_sub_region,
    updated_at = NOW();

ALTER TABLE public.postcard_tag_data ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS postcard_tag_data_select ON public.postcard_tag_data;
CREATE POLICY postcard_tag_data_select ON public.postcard_tag_data
  FOR SELECT TO anon, authenticated
  USING (true);

REVOKE ALL ON public.postcard_tag_data FROM anon, authenticated;
GRANT SELECT (postcard_guid, tags) ON public.postcard_tag_data TO anon, authenticated;
GRANT ALL ON public.postcard_tag_data TO service_role;

CREATE OR REPLACE FUNCTION public.add_postcard_tag_snapshot(
  p_guid text,
  p_tag text,
  p_name text,
  p_latitude double precision,
  p_longitude double precision,
  p_image_url text,
  p_country_code text DEFAULT NULL,
  p_sub_region text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tag text := btrim(p_tag);
  v_existing_tags text[] := '{}';
  v_merged_tags text[] := '{}';
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF v_tag = '' OR char_length(v_tag) > 10 THEN
    RAISE EXCEPTION 'Tag must contain 1 to 10 characters';
  END IF;
  IF p_guid IS NULL OR btrim(p_guid) = '' OR p_name IS NULL OR btrim(p_name) = ''
     OR p_latitude IS NULL OR p_latitude < -90 OR p_latitude > 90
     OR p_longitude IS NULL OR p_longitude < -180 OR p_longitude > 180 THEN
    RAISE EXCEPTION 'Incomplete postcard snapshot';
  END IF;

  SELECT tags INTO v_existing_tags
  FROM public.postcard_tag_data
  WHERE postcard_guid = p_guid;

  SELECT COALESCE(array_agg(item ORDER BY first_position), '{}')
  INTO v_merged_tags
  FROM (
    SELECT item, MIN(position) AS first_position
    FROM unnest(
      COALESCE(v_existing_tags, '{}')
      || ARRAY[v_tag]
    ) WITH ORDINALITY AS values_with_position(item, position)
    WHERE btrim(item) <> ''
    GROUP BY item
  ) AS unique_tags;

  IF cardinality(v_merged_tags) > 8 THEN
    RAISE EXCEPTION 'A postcard can have at most 8 tags';
  END IF;

  INSERT INTO public.postcard_tag_data (
    postcard_guid,
    postcard_name,
    postcard_latitude,
    postcard_longitude,
    postcard_image_url,
    tags,
    postcard_country_code,
    postcard_sub_region,
    created_by
  ) VALUES (
    p_guid,
    p_name,
    p_latitude,
    p_longitude,
    COALESCE(p_image_url, ''),
    v_merged_tags,
    p_country_code,
    p_sub_region,
    auth.uid()
  )
  ON CONFLICT (postcard_guid) DO UPDATE
  SET postcard_name = EXCLUDED.postcard_name,
      postcard_latitude = EXCLUDED.postcard_latitude,
      postcard_longitude = EXCLUDED.postcard_longitude,
      postcard_image_url = EXCLUDED.postcard_image_url,
      tags = EXCLUDED.tags,
      postcard_country_code = COALESCE(EXCLUDED.postcard_country_code, postcard_tag_data.postcard_country_code),
      postcard_sub_region = COALESCE(EXCLUDED.postcard_sub_region, postcard_tag_data.postcard_sub_region),
      updated_at = NOW();

  UPDATE public.holders
  SET postcard_tags = v_merged_tags
  WHERE postcard_guid = p_guid;

  UPDATE public.wishlists
  SET postcard_tags = v_merged_tags
  WHERE postcard_guid = p_guid;
END;
$$;

REVOKE ALL ON FUNCTION public.add_postcard_tag_snapshot(
  text, text, text, double precision, double precision, text, text, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_postcard_tag_snapshot(
  text, text, text, double precision, double precision, text, text, text
) TO authenticated;

-- Keep the old two-argument RPC working during the short transition window.
DROP FUNCTION IF EXISTS public.add_postcard_tag(text, text);

CREATE OR REPLACE FUNCTION public.add_postcard_tag(p_guid text, p_tag text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.postcards%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.postcards WHERE guid = p_guid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Postcard not found';
  END IF;
  PERFORM public.add_postcard_tag_snapshot(
    p.guid,
    p_tag,
    p.name,
    p.latitude,
    p.longitude,
    p.image_url,
    p.country_code,
    p.sub_region
  );
END;
$$;

REVOKE ALL ON FUNCTION public.add_postcard_tag(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_postcard_tag(text, text) TO authenticated;

-- 4. A read-only catalog view for server-side share metadata. It stores no
-- duplicate rows and is sourced only from the small activity/override tables.
CREATE OR REPLACE VIEW public.postcard_activity_catalog
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (snapshot.postcard_guid)
  snapshot.postcard_guid AS guid,
  snapshot.postcard_name AS name,
  snapshot.postcard_latitude AS latitude,
  snapshot.postcard_longitude AS longitude,
  snapshot.postcard_image_url AS image_url,
  snapshot.postcard_tags AS tags,
  snapshot.postcard_country_code AS country_code,
  snapshot.postcard_sub_region AS sub_region
FROM (
  SELECT
    h.postcard_guid,
    h.postcard_name,
    h.postcard_latitude,
    h.postcard_longitude,
    h.postcard_image_url,
    h.postcard_tags,
    h.postcard_country_code,
    h.postcard_sub_region,
    h.updated_at AS snapshot_at,
    1 AS source_priority
  FROM public.holders AS h
  WHERE h.postcard_name IS NOT NULL

  UNION ALL

  SELECT
    w.postcard_guid,
    w.postcard_name,
    w.postcard_latitude,
    w.postcard_longitude,
    w.postcard_image_url,
    w.postcard_tags,
    w.postcard_country_code,
    w.postcard_sub_region,
    w.created_at AS snapshot_at,
    2 AS source_priority
  FROM public.wishlists AS w
  WHERE w.postcard_name IS NOT NULL

  UNION ALL

  SELECT
    t.postcard_guid,
    t.postcard_name,
    t.postcard_latitude,
    t.postcard_longitude,
    t.postcard_image_url,
    t.tags,
    t.postcard_country_code,
    t.postcard_sub_region,
    t.updated_at AS snapshot_at,
    0 AS source_priority
  FROM public.postcard_tag_data AS t

  UNION ALL

  SELECT
    m.guid,
    m.name,
    m.latitude,
    m.longitude,
    m.image_url,
    m.tags,
    m.country_code,
    m.sub_region,
    m.updated_at AS snapshot_at,
    3 AS source_priority
  FROM public.manual_postcards AS m
) AS snapshot
ORDER BY snapshot.postcard_guid, snapshot.snapshot_at DESC NULLS LAST, snapshot.source_priority;

REVOKE ALL ON public.postcard_activity_catalog FROM anon, authenticated;
GRANT SELECT ON public.postcard_activity_catalog TO service_role;

-- 5. Trending now aggregates only holders and wishlists, then reads the latest
-- snapshot from the activity catalog instead of joining public.postcards.
DROP FUNCTION IF EXISTS public.get_trending_postcards(
  int, double precision, double precision, double precision, double precision, text, text
);

CREATE OR REPLACE FUNCTION public.get_trending_postcards(
  p_limit int DEFAULT 50,
  p_min_lat double precision DEFAULT NULL,
  p_max_lat double precision DEFAULT NULL,
  p_min_lng double precision DEFAULT NULL,
  p_max_lng double precision DEFAULT NULL,
  p_country_code text DEFAULT NULL,
  p_sub_region text DEFAULT NULL
)
RETURNS TABLE (
  out_guid text,
  out_name text,
  out_latitude double precision,
  out_longitude double precision,
  out_image_url text,
  out_tags text[],
  out_country_code text,
  out_sub_region text,
  out_holder_count bigint,
  out_recent_holder_count bigint,
  out_wishlist_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH holder_agg AS (
    SELECT
      h.postcard_guid,
      COUNT(*)::bigint AS total_holders,
      COUNT(*) FILTER (
        WHERE h.created_at >= NOW() - INTERVAL '7 days'
      )::bigint AS recent_holders
    FROM public.holders AS h
    WHERE h.is_active = true
    GROUP BY h.postcard_guid
  ),
  wish_agg AS (
    SELECT
      w.postcard_guid,
      COUNT(*)::bigint AS wish_count
    FROM public.wishlists AS w
    WHERE w.is_public = true
    GROUP BY w.postcard_guid
  ),
  combined_agg AS (
    SELECT
      COALESCE(h.postcard_guid, w.postcard_guid) AS guid,
      COALESCE(h.total_holders, 0)::bigint AS total_holders,
      COALESCE(h.recent_holders, 0)::bigint AS recent_holders,
      COALESCE(w.wish_count, 0)::bigint AS wish_count
    FROM holder_agg AS h
    FULL OUTER JOIN wish_agg AS w ON w.postcard_guid = h.postcard_guid
  )
  SELECT
    pc.guid,
    pc.name,
    pc.latitude,
    pc.longitude,
    pc.image_url,
    COALESCE(pc.tags, '{}'),
    pc.country_code,
    pc.sub_region,
    activity.total_holders,
    activity.recent_holders,
    activity.wish_count
  FROM combined_agg AS activity
  JOIN public.postcard_activity_catalog AS pc ON pc.guid = activity.guid
  WHERE (p_country_code IS NULL OR pc.country_code = p_country_code)
    AND (p_sub_region IS NULL OR pc.sub_region = p_sub_region)
    AND (p_min_lat IS NULL OR pc.latitude >= p_min_lat)
    AND (p_max_lat IS NULL OR pc.latitude <= p_max_lat)
    AND (p_min_lng IS NULL OR pc.longitude >= p_min_lng)
    AND (p_max_lng IS NULL OR pc.longitude <= p_max_lng)
  ORDER BY
    activity.recent_holders DESC,
    activity.wish_count DESC,
    activity.total_holders DESC,
    pc.guid ASC
  LIMIT GREATEST(0, LEAST(COALESCE(p_limit, 50), 200));
$$;

REVOKE ALL ON FUNCTION public.get_trending_postcards(
  int, double precision, double precision, double precision, double precision, text, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_trending_postcards(
  int, double precision, double precision, double precision, double precision, text, text
) TO anon, authenticated, service_role;

-- 6. Retire public catalog RPCs that the IndexedDB client no longer calls.
DROP FUNCTION IF EXISTS public.nearby_postcards(double precision, double precision, integer);
DROP FUNCTION IF EXISTS public.nearby_postcards(double precision, double precision, integer, integer);
DROP FUNCTION IF EXISTS public.get_random_postcards(
  int, text, double precision, double precision, double precision, double precision
);
DROP FUNCTION IF EXISTS public.get_random_postcards(
  int, text, double precision, double precision, double precision, double precision, text
);
DROP FUNCTION IF EXISTS public.get_random_postcards(
  int, text, double precision, double precision, double precision, double precision, text, text
);

-- 7. Remove the foreign-key dependency. The source table remains untouched so
-- the current production version can continue operating during verification.
DO $$
DECLARE
  dependency record;
BEGIN
  FOR dependency IN
    SELECT conrelid::regclass AS table_name, conname
    FROM pg_constraint
    WHERE contype = 'f'
      AND confrelid = 'public.postcards'::regclass
      AND conrelid IN ('public.holders'::regclass, 'public.wishlists'::regclass, 'public.tag_reports'::regclass)
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', dependency.table_name, dependency.conname);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- The SQL Editor shows this result after a successful migration. The first
-- three values must be zero; the final two are informational preservation counts.
SELECT 'holders_incomplete_snapshots' AS metric, COUNT(*)::bigint AS value
FROM public.holders
WHERE postcard_name IS NULL OR postcard_latitude IS NULL OR postcard_longitude IS NULL
UNION ALL
SELECT 'wishlists_incomplete_snapshots', COUNT(*)::bigint
FROM public.wishlists
WHERE postcard_name IS NULL OR postcard_latitude IS NULL OR postcard_longitude IS NULL
UNION ALL
SELECT 'tag_reports_incomplete_snapshots', COUNT(*)::bigint
FROM public.tag_reports
WHERE postcard_name IS NULL OR postcard_latitude IS NULL OR postcard_longitude IS NULL
UNION ALL
SELECT 'manual_postcards_preserved', COUNT(*)::bigint FROM public.manual_postcards
UNION ALL
SELECT 'tag_records_preserved', COUNT(*)::bigint FROM public.postcard_tag_data;

-- After the new production version has been verified, the remaining compatibility
-- RPC can be removed and the old source table can be dropped without CASCADE:
-- DROP FUNCTION public.add_postcard_tag(text, text);
-- DROP TABLE public.postcards;
