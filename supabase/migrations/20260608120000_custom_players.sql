-- Admin-created players. IDs start high to avoid colliding with the static players.json ids.
CREATE TABLE public.custom_players (
  player_id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY (START WITH 1000000000 INCREMENT BY 1),
  name TEXT NOT NULL,
  club_id BIGINT,
  club_name TEXT,
  position TEXT,
  image_url TEXT,
  value BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.custom_players TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.custom_players TO authenticated;
GRANT ALL ON public.custom_players TO service_role;
ALTER TABLE public.custom_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read custom players" ON public.custom_players
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins can insert custom players" ON public.custom_players
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update custom players" ON public.custom_players
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete custom players" ON public.custom_players
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
