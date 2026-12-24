-- Hand-written migration: SQL helpers used by the station search query.
-- ecx_is_open() mirrors isOpenAt() in @echargex/shared (availability.ts), but evaluates opening hours in the
-- station's own IANA time zone so results are correct regardless of the server's TZ.
CREATE OR REPLACE FUNCTION ecx_hhmm_to_minutes(p_hhmm text) RETURNS integer
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $$
  SELECT split_part(p_hhmm, ':', 1)::int * 60 + COALESCE(NULLIF(split_part(p_hhmm, ':', 2), '')::int, 0)
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION ecx_is_open(p_hours jsonb, p_tz text, p_at timestamptz DEFAULT now()) RETURNS boolean
  LANGUAGE sql STABLE PARALLEL SAFE AS $$
  WITH ctx AS (
    SELECT EXTRACT(DOW FROM local_ts)::int AS day,
           (EXTRACT(HOUR FROM local_ts) * 60 + EXTRACT(MINUTE FROM local_ts))::int AS minutes
    FROM (SELECT (p_at AT TIME ZONE COALESCE(p_tz, 'UTC')) AS local_ts) AS l
  ),
  periods AS (
    SELECT (e->>'weekday')::int AS weekday,
           ecx_hhmm_to_minutes(e->>'open') AS open_min,
           ecx_hhmm_to_minutes(e->>'close') AS close_min
    FROM jsonb_array_elements(COALESCE(p_hours->'periods', '[]'::jsonb)) AS e
  )
  SELECT COALESCE((p_hours->>'twentyFourSeven')::boolean, false) OR EXISTS (
    SELECT 1 FROM ctx, periods
    WHERE (close_min > open_min AND weekday = ctx.day AND ctx.minutes >= open_min AND ctx.minutes < close_min)
       OR (close_min <= open_min AND (
            (weekday = ctx.day AND ctx.minutes >= open_min)
         OR (weekday = (ctx.day + 6) % 7 AND ctx.minutes < close_min)))
  )
$$;
