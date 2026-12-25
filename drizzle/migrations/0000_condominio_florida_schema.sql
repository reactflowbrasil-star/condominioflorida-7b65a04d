CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

CREATE TYPE public.app_role AS ENUM ('condomino', 'gerente', 'admin');
CREATE TYPE public.area_code AS ENUM ('pool', 'hall');
CREATE TYPE public.reservation_status AS ENUM ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show');
CREATE TYPE public.checkin_result AS ENUM ('success', 'invalid', 'expired', 'duplicate', 'out_of_window');
CREATE TYPE public.infraction_status AS ENUM ('open', 'notified', 'resolved');

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

-- ---------- profiles ----------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL,
  bloco text NOT NULL DEFAULT '-',
  apto text NOT NULL DEFAULT '-',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profiles_bloco_apto_idx ON public.profiles (bloco, apto);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (nome) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- user_roles ----------
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('gerente', 'admin'))
$$;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated, service_role;

CREATE POLICY "Ler o proprio papel" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "Ler proprio perfil ou gerencia" ON public.profiles FOR SELECT TO authenticated
  USING (id = (select auth.uid()) OR (select public.is_staff((select auth.uid()))));
CREATE POLICY "Editar proprio perfil" ON public.profiles FOR UPDATE TO authenticated
  USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

-- Novo cadastro: cria perfil e papel de condômino (o papel nunca vem do formulário)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, bloco, apto)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(left(trim(NEW.raw_user_meta_data ->> 'nome'), 120), ''), split_part(NEW.email, '@', 1), 'Morador'),
    COALESCE(NULLIF(left(trim(NEW.raw_user_meta_data ->> 'bloco'), 10), ''), '-'),
    COALESCE(NULLIF(left(trim(NEW.raw_user_meta_data ->> 'apto'), 10), ''), '-')
  )
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'condomino')
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------- areas ----------
CREATE TABLE public.areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code public.area_code NOT NULL UNIQUE,
  nome text NOT NULL,
  descricao text NOT NULL DEFAULT '',
  regras text NOT NULL DEFAULT '',
  slots_config jsonb NOT NULL DEFAULT '[]'::jsonb,
  checkin_tolerance_min integer NOT NULL DEFAULT 15,
  noshow_grace_hours integer NOT NULL DEFAULT 1,
  cancel_deadline_hours integer NOT NULL DEFAULT 2,
  max_advance_days integer NOT NULL DEFAULT 30,
  ativa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.areas TO authenticated;
GRANT ALL ON public.areas TO service_role;
ALTER TABLE public.areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Moradores leem areas" ON public.areas FOR SELECT TO authenticated USING (true);
CREATE POLICY "Gerencia edita areas" ON public.areas FOR UPDATE TO authenticated
  USING ((select public.is_staff((select auth.uid())))) WITH CHECK ((select public.is_staff((select auth.uid()))));
CREATE TRIGGER areas_updated_at BEFORE UPDATE ON public.areas FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.areas (code, nome, descricao, regras, slots_config, checkin_tolerance_min, noshow_grace_hours, cancel_deadline_hours, max_advance_days) VALUES
('pool', 'Piscina', 'Piscina adulto e infantil com deck e espreguiçadeiras.',
 E'Apresente o QR Code na portaria para liberar o acesso.\nMáximo de 4 convidados por apartamento.\nCrianças menores de 12 anos somente acompanhadas.\nProibido vidro na área molhada.\nCancele com pelo menos 2 horas de antecedência.',
 '[{"label":"Manhã","start":"08:00","end":"14:00"},{"label":"Tarde","start":"14:00","end":"20:00"}]'::jsonb, 15, 1, 2, 14),
('hall', 'Salão de Festas', 'Salão climatizado com cozinha de apoio, para até 60 pessoas.',
 E'Apresente o QR Code à gerência para retirar as chaves.\nSom ambiente até 22h, conforme o regimento.\nLista de convidados deve ser entregue na portaria.\nEntregue o salão limpo e sem decoração.\nCancele com pelo menos 24 horas de antecedência.',
 '[{"label":"Período integral","start":"10:00","end":"22:00"},{"label":"Almoço","start":"10:00","end":"16:00"},{"label":"Noite","start":"16:00","end":"22:00"}]'::jsonb, 15, 2, 24, 60);

-- ---------- reservations ----------
CREATE TABLE public.reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  area_id uuid NOT NULL REFERENCES public.areas(id) ON DELETE RESTRICT,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  status public.reservation_status NOT NULL DEFAULT 'confirmed',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reservations_range_valid CHECK (end_at > start_at),
  CONSTRAINT reservations_no_overlap EXCLUDE USING gist (
    area_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status <> 'cancelled')
);
CREATE INDEX reservations_user_start_idx ON public.reservations (user_id, start_at DESC);
CREATE INDEX reservations_area_start_idx ON public.reservations (area_id, start_at);
CREATE INDEX reservations_status_end_idx ON public.reservations (status, end_at);
GRANT SELECT ON public.reservations TO authenticated;
GRANT ALL ON public.reservations TO service_role;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ler proprias reservas ou gerencia" ON public.reservations FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.is_staff((select auth.uid()))));
CREATE TRIGGER reservations_updated_at BEFORE UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- qr_tokens ----------
CREATE TABLE public.qr_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  nonce_token text NOT NULL UNIQUE,
  short_code text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX qr_tokens_reservation_idx ON public.qr_tokens (reservation_id, created_at DESC);
CREATE INDEX qr_tokens_short_code_idx ON public.qr_tokens (short_code);
GRANT SELECT ON public.qr_tokens TO authenticated;
GRANT ALL ON public.qr_tokens TO service_role;
ALTER TABLE public.qr_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ler proprios codigos ou gerencia" ON public.qr_tokens FOR SELECT TO authenticated
  USING (
    reservation_id IN (SELECT r.id FROM public.reservations r WHERE r.user_id = (select auth.uid()))
    OR (select public.is_staff((select auth.uid())))
  );
CREATE TRIGGER qr_tokens_updated_at BEFORE UPDATE ON public.qr_tokens FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- check_ins ----------
CREATE TABLE public.check_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid REFERENCES public.reservations(id) ON DELETE SET NULL,
  scanned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  scanned_at timestamptz NOT NULL DEFAULT now(),
  result public.checkin_result NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX check_ins_reservation_idx ON public.check_ins (reservation_id);
CREATE INDEX check_ins_scanned_by_idx ON public.check_ins (scanned_by);
CREATE INDEX check_ins_scanned_at_idx ON public.check_ins (scanned_at DESC);
GRANT SELECT ON public.check_ins TO authenticated;
GRANT ALL ON public.check_ins TO service_role;
ALTER TABLE public.check_ins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Gerencia le check-ins" ON public.check_ins FOR SELECT TO authenticated
  USING ((select public.is_staff((select auth.uid()))));

-- ---------- infractions ----------
CREATE TABLE public.infractions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid REFERENCES public.reservations(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  descricao text NOT NULL,
  status public.infraction_status NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX infractions_user_idx ON public.infractions (user_id, created_at DESC);
CREATE INDEX infractions_reservation_idx ON public.infractions (reservation_id);
CREATE INDEX infractions_created_by_idx ON public.infractions (created_by);
CREATE INDEX infractions_status_idx ON public.infractions (status, created_at DESC);
GRANT SELECT ON public.infractions TO authenticated;
GRANT UPDATE (status) ON public.infractions TO authenticated;
GRANT ALL ON public.infractions TO service_role;
ALTER TABLE public.infractions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ler proprias ocorrencias ou gerencia" ON public.infractions FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.is_staff((select auth.uid()))));
CREATE POLICY "Gerencia atualiza ocorrencias" ON public.infractions FOR UPDATE TO authenticated
  USING ((select public.is_staff((select auth.uid())))) WITH CHECK ((select public.is_staff((select auth.uid()))));
CREATE TRIGGER infractions_updated_at BEFORE UPDATE ON public.infractions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- no-show (gerência) ----------
CREATE VIEW public.no_show_candidates WITH (security_invoker = on) AS
SELECT r.id AS reservation_id, r.user_id, r.area_id, a.nome AS area_nome, a.code AS area_code,
       r.start_at, r.end_at, p.nome, p.bloco, p.apto
FROM public.reservations r
JOIN public.areas a ON a.id = r.area_id
JOIN public.profiles p ON p.id = r.user_id
WHERE r.status = 'confirmed'
  AND r.end_at + make_interval(hours => a.noshow_grace_hours) < now();
GRANT SELECT ON public.no_show_candidates TO authenticated;

-- ---------- disponibilidade agregada, sem dados pessoais ----------
CREATE OR REPLACE FUNCTION public.get_availability(_area_id uuid, _from date, _to date)
RETURNS TABLE (start_at timestamptz, end_at timestamptz, is_mine boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.start_at, r.end_at, (r.user_id = auth.uid()) AS is_mine
  FROM public.reservations r
  WHERE auth.uid() IS NOT NULL
    AND r.area_id = _area_id
    AND r.status <> 'cancelled'
    AND r.start_at < ((_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
    AND r.end_at > (_from::timestamp AT TIME ZONE 'America/Sao_Paulo')
  ORDER BY r.start_at
$$;

-- ---------- criar reserva ----------
CREATE OR REPLACE FUNCTION public.create_reservation(_area_id uuid, _date date, _slot_start text, _slot_end text, _notes text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_area public.areas;
  v_start timestamptz;
  v_end timestamptz;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Faça login para reservar.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND ativo) THEN
    RAISE EXCEPTION 'Seu cadastro está inativo. Procure a administração.';
  END IF;
  SELECT * INTO v_area FROM public.areas WHERE id = _area_id AND ativa;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta área não está disponível para reservas.'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_area.slots_config) s
    WHERE s ->> 'start' = _slot_start AND s ->> 'end' = _slot_end
  ) THEN
    RAISE EXCEPTION 'Horário inválido para esta área.';
  END IF;
  v_start := (_date + _slot_start::time) AT TIME ZONE 'America/Sao_Paulo';
  v_end := (_date + _slot_end::time) AT TIME ZONE 'America/Sao_Paulo';
  IF v_end <= now() THEN RAISE EXCEPTION 'Este horário já terminou.'; END IF;
  IF _date > (now() AT TIME ZONE 'America/Sao_Paulo')::date + v_area.max_advance_days THEN
    RAISE EXCEPTION 'Reservas para % só podem ser feitas com até % dias de antecedência.', v_area.nome, v_area.max_advance_days;
  END IF;
  BEGIN
    INSERT INTO public.reservations (user_id, area_id, start_at, end_at, status, notes)
    VALUES (v_uid, _area_id, v_start, v_end, 'confirmed', NULLIF(left(trim(COALESCE(_notes, '')), 500), ''))
    RETURNING id INTO v_id;
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Este horário acabou de ser reservado. Escolha outro.';
  END;
  RETURN v_id;
END $$;

-- ---------- cancelar reserva ----------
CREATE OR REPLACE FUNCTION public.cancel_reservation(_reservation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_res public.reservations;
  v_area public.areas;
  v_staff boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Faça login para continuar.'; END IF;
  v_staff := public.is_staff(v_uid);
  SELECT * INTO v_res FROM public.reservations WHERE id = _reservation_id FOR UPDATE;
  IF NOT FOUND OR (v_res.user_id <> v_uid AND NOT v_staff) THEN
    RAISE EXCEPTION 'Reserva não encontrada.';
  END IF;
  IF v_res.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'Esta reserva não pode mais ser cancelada.';
  END IF;
  SELECT * INTO v_area FROM public.areas WHERE id = v_res.area_id;
  IF NOT v_staff AND now() > v_res.start_at - make_interval(hours => v_area.cancel_deadline_hours) THEN
    RAISE EXCEPTION 'O cancelamento só é permitido até % h antes do início.', v_area.cancel_deadline_hours;
  END IF;
  UPDATE public.reservations SET status = 'cancelled' WHERE id = _reservation_id;
  DELETE FROM public.qr_tokens WHERE reservation_id = _reservation_id AND used_at IS NULL;
END $$;

-- ---------- gerar QR temporário ----------
CREATE OR REPLACE FUNCTION public.generate_qr_token(_reservation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_res public.reservations;
  v_nonce text;
  v_short text;
  v_exp timestamptz := now() + interval '90 seconds';
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Faça login para continuar.'; END IF;
  SELECT * INTO v_res FROM public.reservations WHERE id = _reservation_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reserva não encontrada.'; END IF;
  IF v_res.status <> 'confirmed' THEN RAISE EXCEPTION 'Esta reserva não está ativa para gerar QR Code.'; END IF;
  IF v_res.end_at <= now() THEN RAISE EXCEPTION 'O horário desta reserva já terminou.'; END IF;
  DELETE FROM public.qr_tokens WHERE reservation_id = _reservation_id AND used_at IS NULL;
  v_nonce := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_short := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  INSERT INTO public.qr_tokens (reservation_id, nonce_token, short_code, expires_at)
  VALUES (_reservation_id, v_nonce, v_short, v_exp);
  RETURN jsonb_build_object('token', v_nonce, 'short_code', v_short, 'expires_at', v_exp);
END $$;

-- ---------- validar QR e fazer check-in ----------
CREATE OR REPLACE FUNCTION public.validate_qr_checkin(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := left(trim(COALESCE(_code, '')), 200);
  v_tok public.qr_tokens;
  v_res public.reservations;
  v_area public.areas;
  v_prof public.profiles;
  v_result public.checkin_result;
  v_reason text;
  v_info jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff(v_uid) THEN
    RAISE EXCEPTION 'Apenas a gerência pode validar acessos.';
  END IF;
  IF upper(left(v_code, 4)) = 'CF1:' THEN v_code := substr(v_code, 5); END IF;
  v_code := regexp_replace(v_code, '[\s-]', '', 'g');

  SELECT * INTO v_tok FROM public.qr_tokens
  WHERE nonce_token = lower(v_code) OR short_code = upper(v_code)
  ORDER BY created_at DESC LIMIT 1 FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.check_ins (reservation_id, scanned_by, result, reason)
    VALUES (NULL, v_uid, 'invalid', 'Código não reconhecido');
    RETURN jsonb_build_object('result', 'invalid', 'reason', 'Código não reconhecido. Peça ao morador para renovar o QR Code.');
  END IF;

  SELECT * INTO v_res FROM public.reservations WHERE id = v_tok.reservation_id FOR UPDATE;
  SELECT * INTO v_area FROM public.areas WHERE id = v_res.area_id;
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_res.user_id;
  v_info := jsonb_build_object('nome', v_prof.nome, 'bloco', v_prof.bloco, 'apto', v_prof.apto,
    'area', v_area.nome, 'start_at', v_res.start_at, 'end_at', v_res.end_at);

  IF v_tok.used_at IS NOT NULL OR v_res.status = 'checked_in' THEN
    v_result := 'duplicate'; v_reason := 'Este acesso já foi utilizado.';
  ELSIF v_res.status <> 'confirmed' THEN
    v_result := 'invalid'; v_reason := 'A reserva não está mais ativa.';
  ELSIF v_tok.expires_at < now() THEN
    v_result := 'expired'; v_reason := 'QR Code expirado. Peça ao morador para renovar.';
  ELSIF now() < v_res.start_at - make_interval(mins => v_area.checkin_tolerance_min) OR now() > v_res.end_at THEN
    v_result := 'out_of_window'; v_reason := 'Fora do horário da reserva.';
  ELSE
    v_result := 'success'; v_reason := 'Acesso liberado.';
    UPDATE public.qr_tokens SET used_at = now() WHERE id = v_tok.id;
    UPDATE public.reservations SET status = 'checked_in' WHERE id = v_res.id;
  END IF;

  INSERT INTO public.check_ins (reservation_id, scanned_by, result, reason)
  VALUES (v_res.id, v_uid, v_result, v_reason);
  RETURN jsonb_build_object('result', v_result, 'reason', v_reason, 'reservation', v_info);
END $$;

-- ---------- registrar ocorrência / no-show ----------
CREATE OR REPLACE FUNCTION public.register_infraction(_reservation_id uuid, _descricao text, _mark_no_show boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_res public.reservations;
  v_area public.areas;
  v_desc text := left(trim(COALESCE(_descricao, '')), 1000);
  v_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff(v_uid) THEN
    RAISE EXCEPTION 'Apenas a gerência pode registrar ocorrências.';
  END IF;
  IF length(v_desc) < 3 THEN RAISE EXCEPTION 'Descreva a ocorrência.'; END IF;
  SELECT * INTO v_res FROM public.reservations WHERE id = _reservation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reserva não encontrada.'; END IF;
  IF _mark_no_show THEN
    SELECT * INTO v_area FROM public.areas WHERE id = v_res.area_id;
    IF v_res.status <> 'confirmed' OR v_res.end_at + make_interval(hours => v_area.noshow_grace_hours) >= now() THEN
      RAISE EXCEPTION 'Esta reserva não está pendente de no-show.';
    END IF;
    UPDATE public.reservations SET status = 'no_show' WHERE id = v_res.id;
    DELETE FROM public.qr_tokens WHERE reservation_id = v_res.id AND used_at IS NULL;
  END IF;
  INSERT INTO public.infractions (reservation_id, user_id, created_by, descricao)
  VALUES (v_res.id, v_res.user_id, v_uid, v_desc)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.get_availability(uuid, date, date) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.create_reservation(uuid, date, text, text, text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_reservation(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.generate_qr_token(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.validate_qr_checkin(text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.register_infraction(uuid, text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_availability(uuid, date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_reservation(uuid, date, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_reservation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_qr_token(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_qr_checkin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_infraction(uuid, text, boolean) TO authenticated;