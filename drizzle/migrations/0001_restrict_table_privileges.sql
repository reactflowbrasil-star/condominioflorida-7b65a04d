REVOKE ALL ON public.profiles, public.user_roles, public.areas, public.reservations, public.qr_tokens, public.check_ins, public.infractions, public.no_show_candidates FROM anon, authenticated;

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (nome) ON public.profiles TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT SELECT ON public.areas TO authenticated;
GRANT UPDATE (ativa) ON public.areas TO authenticated;
GRANT SELECT ON public.reservations TO authenticated;
GRANT SELECT ON public.qr_tokens TO authenticated;
GRANT SELECT ON public.check_ins TO authenticated;
GRANT SELECT ON public.infractions TO authenticated;
GRANT UPDATE (status) ON public.infractions TO authenticated;
GRANT SELECT ON public.no_show_candidates TO authenticated;