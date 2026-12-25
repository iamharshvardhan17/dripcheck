-- Capsul Space database setup. Run in Supabase -> SQL Editor.
-- Safe to re-run. Gives every user a private wardrobe.

CREATE TABLE IF NOT EXISTS public.clothes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  color TEXT,
  color_name TEXT,
  occasions TEXT[] DEFAULT '{}',
  seasons TEXT[] DEFAULT '{}',
  image_url TEXT,
  favorite BOOLEAN DEFAULT false,
  times_worn INTEGER DEFAULT 0,
  date_added TIMESTAMPTZ DEFAULT timezone('utc', now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS clothes_user_idx ON public.clothes (user_id, date_added DESC);

ALTER TABLE public.clothes ENABLE ROW LEVEL SECURITY;

-- Remove the old "anyone can read/write everything" policy
DROP POLICY IF EXISTS "Allow public read/write for clothes" ON public.clothes;

-- Each signed-in user can only see and change their own rows
DROP POLICY IF EXISTS "Users manage own clothes" ON public.clothes;
CREATE POLICY "Users manage own clothes"
ON public.clothes
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ---- Wear history: which clothes were worn on which day ----
CREATE TABLE IF NOT EXISTS public.wear_log (
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  worn_on DATE NOT NULL,
  cloth_id UUID NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc', now()) NOT NULL,
  PRIMARY KEY (user_id, worn_on, cloth_id)
);

ALTER TABLE public.wear_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own wear log" ON public.wear_log;
CREATE POLICY "Users manage own wear log"
ON public.wear_log
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ---- Plans: which user has which plan ----
-- See everyone who has a plan: Table Editor -> subscriptions. No row means the Free plan.
-- Users can read their own row but can't change it. Only the payment webhook (or you, here) can.
CREATE TABLE IF NOT EXISTS public.subscriptions (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  plan TEXT NOT NULL CHECK (plan IN ('basic', 'pro', 'family')),
  status TEXT NOT NULL DEFAULT 'active',
  paid_until TIMESTAMPTZ, -- empty means no end date (a plan you gave by hand)
  provider_customer_id TEXT,
  provider_subscription_id TEXT UNIQUE,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Where the plan is paid: 'website' (Dodo, or given by hand), 'google' or 'apple' (bought in the app)
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'website';

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.subscriptions FROM anon, authenticated;
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;

DROP POLICY IF EXISTS "Users read own plan" ON public.subscriptions;
CREATE POLICY "Users read own plan"
ON public.subscriptions
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- The plan a user has right now. Renewals get 2 spare days in case the payment is slow.
CREATE OR REPLACE FUNCTION public.plan_of(uid UUID)
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT s.plan FROM public.subscriptions s
     WHERE s.user_id = uid
       AND (
         (s.status IN ('active', 'past_due') AND (s.paid_until IS NULL OR now() < s.paid_until + INTERVAL '2 days'))
         OR (s.status = 'cancelled' AND now() < s.paid_until)
       )),
    'free');
$$;

-- How many clothes a plan can hold. Empty means no limit.
-- Keep the same numbers in src/lib/plans.js, which is what people see.
CREATE OR REPLACE FUNCTION public.clothes_limit(plan TEXT)
RETURNS INTEGER
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE plan WHEN 'basic' THEN 50 WHEN 'pro' THEN NULL WHEN 'family' THEN NULL ELSE 10 END;
$$;

-- What the app asks for: the signed-in user's own plan
CREATE OR REPLACE FUNCTION public.my_plan()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.plan_of(auth.uid());
$$;

REVOKE ALL ON FUNCTION public.plan_of(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.my_plan() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_plan() TO authenticated;

-- Refuses new clothes above the limit. Clothes already saved are never touched.
CREATE OR REPLACE FUNCTION public.check_clothes_limit()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  max_items INTEGER;
BEGIN
  -- One save at a time per user, so two quick saves can't both slip in
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::TEXT, 0));
  -- Saving something that is already there isn't a new item
  IF EXISTS (SELECT 1 FROM public.clothes c WHERE c.id = NEW.id AND c.user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;
  max_items := public.clothes_limit(public.plan_of(NEW.user_id));
  IF max_items IS NOT NULL
     AND (SELECT count(*) FROM public.clothes c WHERE c.user_id = NEW.user_id) >= max_items THEN
    RAISE EXCEPTION 'PLAN_LIMIT';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.check_clothes_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS clothes_limit ON public.clothes;
CREATE TRIGGER clothes_limit
BEFORE INSERT ON public.clothes
FOR EACH ROW EXECUTE FUNCTION public.check_clothes_limit();

-- ---- Photos: a private folder for each person ----
-- Only the owner can see, add or delete their photos. JPG, PNG or WebP, up to 1 MB each.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', false, 1048576, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- A few more photos than clothes are allowed, for changing a photo. No plan can fill the storage.
-- After a bigger plan ends people keep their clothes, so what they have counts too.
CREATE OR REPLACE FUNCTION public.photo_room()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT count(*) < GREATEST(COALESCE(public.clothes_limit(public.plan_of(auth.uid())), 5000),
                            (SELECT count(*) FROM public.clothes c WHERE c.user_id = auth.uid())) + 20
  FROM storage.objects
  WHERE bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::TEXT;
$$;
REVOKE ALL ON FUNCTION public.photo_room() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.photo_room() TO authenticated;

DROP POLICY IF EXISTS "Users see own photos" ON storage.objects;
CREATE POLICY "Users see own photos" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "Users add own photos" ON storage.objects;
CREATE POLICY "Users add own photos" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::TEXT AND public.photo_room());

DROP POLICY IF EXISTS "Users delete own photos" ON storage.objects;
CREATE POLICY "Users delete own photos" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

-- ---- Sensible sizes, so one account can't fill the database for everyone ----
CREATE OR REPLACE FUNCTION public.check_size()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF length(NEW::TEXT) > 1200000 THEN -- room for photos saved the old way, inside the row
    RAISE EXCEPTION 'TOO_LARGE';
  END IF;
  IF TG_TABLE_NAME = 'wear_log' THEN
    IF NEW.worn_on < DATE '2020-01-01' OR NEW.worn_on > current_date + 1
       OR (SELECT count(*) FROM public.wear_log w WHERE w.user_id = NEW.user_id AND w.worn_on = NEW.worn_on) >= 100 THEN
      RAISE EXCEPTION 'TOO_MANY';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_size() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS size_ok ON public.clothes;
CREATE TRIGGER size_ok BEFORE INSERT OR UPDATE ON public.clothes
FOR EACH ROW EXECUTE FUNCTION public.check_size();
DROP TRIGGER IF EXISTS size_ok ON public.wear_log;
CREATE TRIGGER size_ok BEFORE INSERT OR UPDATE ON public.wear_log
FOR EACH ROW EXECUTE FUNCTION public.check_size();

-- To give someone a plan by hand, change the email and plan, then run this without the dashes:
--   INSERT INTO public.subscriptions (user_id, email, plan)
--   SELECT id, email, 'pro' FROM auth.users WHERE email = 'person@example.com'
--   ON CONFLICT (user_id) DO UPDATE
--   SET plan = EXCLUDED.plan, status = 'active', paid_until = NULL, updated_at = now(),
--       provider = 'website', provider_subscription_id = NULL, provider_customer_id = NULL;

-- ---- If you already have the OLD table (user_id was TEXT 'guest') ----
-- 1) Old rows belong to nobody, so remove them:
--      DELETE FROM public.clothes;
-- 2) Then convert the column:
--      ALTER TABLE public.clothes DROP COLUMN user_id;
--      ALTER TABLE public.clothes ADD COLUMN user_id UUID NOT NULL
--        DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
