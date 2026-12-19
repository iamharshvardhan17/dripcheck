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

-- ---- If you already have the OLD table (user_id was TEXT 'guest') ----
-- 1) Old rows belong to nobody, so remove them:
--      DELETE FROM public.clothes;
-- 2) Then convert the column:
--      ALTER TABLE public.clothes DROP COLUMN user_id;
--      ALTER TABLE public.clothes ADD COLUMN user_id UUID NOT NULL
--        DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
