-- Saved squads: club plans and free XIs. One row per saved project, owned by a user.
CREATE TABLE public.plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'club_plan',
  club_id BIGINT,
  club_name TEXT,
  formation TEXT NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.plans TO authenticated;
GRANT ALL ON public.plans TO service_role;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own plans" ON public.plans
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users insert own plans" ON public.plans
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own plans" ON public.plans
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own plans" ON public.plans
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX plans_user_idx ON public.plans (user_id, created_at DESC);
