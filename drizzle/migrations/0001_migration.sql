-- Links an imported (original) account to a verified Lovable Cloud account with the same email,
-- then re-points every imported record from the original user ID to the new account.
CREATE OR REPLACE FUNCTION public.claim_legacy_account(_auth_user_id uuid, _email text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rec public.legacy_users%ROWTYPE;
  legacy uuid;
  matches int;
BEGIN
  SELECT count(*) INTO matches FROM public.legacy_users WHERE lower(email) = lower(_email) AND auth_user_id IS NULL;
  IF matches <> 1 THEN RETURN false; END IF;
  SELECT * INTO rec FROM public.legacy_users WHERE lower(email) = lower(_email) AND auth_user_id IS NULL FOR UPDATE;
  BEGIN legacy := rec.legacy_id::uuid; EXCEPTION WHEN others THEN RETURN false; END;
  UPDATE public.legacy_users SET auth_user_id = _auth_user_id, claimed_at = now() WHERE legacy_id = rec.legacy_id;
  IF rec.name <> '' THEN UPDATE public.profiles SET name = rec.name WHERE id = _auth_user_id; END IF;
  INSERT INTO public.user_roles (user_id, role) SELECT _auth_user_id, unnest(rec.roles) ON CONFLICT DO NOTHING;
  UPDATE public.account_profiles SET user_id = _auth_user_id WHERE user_id = legacy;
  UPDATE public.community_profiles SET user_id = _auth_user_id WHERE user_id = legacy;
  UPDATE public.event_listings SET owner_user_id = _auth_user_id WHERE owner_user_id = legacy;
  UPDATE public.sac_events SET owner_user_id = _auth_user_id WHERE owner_user_id = legacy;
  UPDATE public.sac_saved_events SET user_id = _auth_user_id WHERE user_id = legacy;
  UPDATE public.sac_event_likes SET user_id = _auth_user_id WHERE user_id = legacy;
  UPDATE public.sac_follows SET user_id = _auth_user_id WHERE user_id = legacy;
  UPDATE public.sac_bookings SET user_id = _auth_user_id WHERE user_id = legacy;
  UPDATE public.media_files SET owner_user_id = _auth_user_id WHERE owner_user_id = legacy;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_legacy_account(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_legacy_account(uuid, text) TO service_role;