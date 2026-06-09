-- RLS policies on player_overrides / custom_players call has_role() as the
-- querying role (authenticated). Postgres still checks EXECUTE permission for
-- the caller even for SECURITY DEFINER functions, so authenticated needs it.
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
