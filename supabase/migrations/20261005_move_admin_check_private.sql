/*
# Move administrator check outside the public API

1. Security change
- Move the administrator-only helper into a non-exposed schema.
- Remove its public execution grants so it cannot be called through the Data API.
- Keep the existing row policies working through the private helper.

2. Data safety
- No tables, columns, or records are removed or changed.
- No financial table is created or modified.
*/

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Admins can create regionals" ON public.regionals;
CREATE POLICY "Admins can create regionals" ON public.regionals FOR INSERT TO authenticated WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can update regionals" ON public.regionals;
CREATE POLICY "Admins can update regionals" ON public.regionals FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can delete regionals" ON public.regionals;
CREATE POLICY "Admins can delete regionals" ON public.regionals FOR DELETE TO authenticated USING (private.is_admin());

DROP POLICY IF EXISTS "Admins can create missions" ON public.missions;
CREATE POLICY "Admins can create missions" ON public.missions FOR INSERT TO authenticated WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can update missions" ON public.missions;
CREATE POLICY "Admins can update missions" ON public.missions FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can delete missions" ON public.missions;
CREATE POLICY "Admins can delete missions" ON public.missions FOR DELETE TO authenticated USING (private.is_admin());

DROP POLICY IF EXISTS "Admins can create sectors" ON public.sectors;
CREATE POLICY "Admins can create sectors" ON public.sectors FOR INSERT TO authenticated WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can update sectors" ON public.sectors;
CREATE POLICY "Admins can update sectors" ON public.sectors FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can delete sectors" ON public.sectors;
CREATE POLICY "Admins can delete sectors" ON public.sectors FOR DELETE TO authenticated USING (private.is_admin());

DROP POLICY IF EXISTS "Users can view permitted profiles" ON public.profiles;
CREATE POLICY "Users can view permitted profiles" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR private.is_admin());
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR private.is_admin()) WITH CHECK (id = auth.uid() OR private.is_admin());
DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
CREATE POLICY "Admins can delete profiles" ON public.profiles FOR DELETE TO authenticated USING (private.is_admin());

DROP POLICY IF EXISTS "Admins can create events" ON public.events;
CREATE POLICY "Admins can create events" ON public.events FOR INSERT TO authenticated WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can update events" ON public.events;
CREATE POLICY "Admins can update events" ON public.events FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
DROP POLICY IF EXISTS "Admins can delete events" ON public.events;
CREATE POLICY "Admins can delete events" ON public.events FOR DELETE TO authenticated USING (private.is_admin());

DROP FUNCTION IF EXISTS public.is_admin();