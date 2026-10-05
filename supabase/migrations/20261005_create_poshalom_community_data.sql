/*
# Create Po Shalom community data foundation

1. New tables
- `regionals`: shared regional units with a name.
- `missions`: missions linked to a regional unit.
- `sectors`: ministry sectors linked to a mission, including an optional description.
- `profiles`: the authenticated person's public profile and coordinator assignment.
- `events`: community events linked to a sector, with date, year, name, and type.

2. Security
- Row-level security is enabled on every table.
- Authenticated people can read the community structure and events.
- Only administrators can create, edit, or remove shared structure and events.
- People can read their own profile; administrators can read all profiles.
- A person can create and edit only their own basic profile fields.
- Role and assignment fields are not client-writable.

3. Important notes
- No financial table is created or modified.
- No sample or invented community or financial records are inserted.
- Existing data is preserved because this migration only creates missing objects and policies.
*/

CREATE TABLE IF NOT EXISTS public.regionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  regional_id uuid NOT NULL REFERENCES public.regionals(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id uuid NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text,
  photo_url text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'regional_coordinator', 'mission_coordinator', 'sector_coordinator', 'user')),
  regional_id uuid REFERENCES public.regionals(id),
  mission_id uuid REFERENCES public.missions(id),
  allowed_sectors uuid[] NOT NULL DEFAULT '{}'::uuid[],
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sector_id uuid NOT NULL REFERENCES public.sectors(id) ON DELETE CASCADE,
  name text NOT NULL,
  date date,
  year integer NOT NULL,
  type text NOT NULL DEFAULT 'Evento' CHECK (type IN ('Evento', 'Setor')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS missions_regional_id_idx ON public.missions(regional_id);
CREATE INDEX IF NOT EXISTS sectors_mission_id_idx ON public.sectors(mission_id);
CREATE INDEX IF NOT EXISTS events_sector_id_idx ON public.events(sector_id);
CREATE INDEX IF NOT EXISTS events_date_idx ON public.events(date);

CREATE OR REPLACE FUNCTION public.is_admin()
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

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

ALTER TABLE public.regionals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view regionals" ON public.regionals;
CREATE POLICY "Authenticated users can view regionals" ON public.regionals FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins can create regionals" ON public.regionals;
CREATE POLICY "Admins can create regionals" ON public.regionals FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can update regionals" ON public.regionals;
CREATE POLICY "Admins can update regionals" ON public.regionals FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can delete regionals" ON public.regionals;
CREATE POLICY "Admins can delete regionals" ON public.regionals FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can view missions" ON public.missions;
CREATE POLICY "Authenticated users can view missions" ON public.missions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins can create missions" ON public.missions;
CREATE POLICY "Admins can create missions" ON public.missions FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can update missions" ON public.missions;
CREATE POLICY "Admins can update missions" ON public.missions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can delete missions" ON public.missions;
CREATE POLICY "Admins can delete missions" ON public.missions FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can view sectors" ON public.sectors;
CREATE POLICY "Authenticated users can view sectors" ON public.sectors FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins can create sectors" ON public.sectors;
CREATE POLICY "Admins can create sectors" ON public.sectors FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can update sectors" ON public.sectors;
CREATE POLICY "Admins can update sectors" ON public.sectors FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can delete sectors" ON public.sectors;
CREATE POLICY "Admins can delete sectors" ON public.sectors FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Users can view permitted profiles" ON public.profiles;
CREATE POLICY "Users can view permitted profiles" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Users can create own profile" ON public.profiles;
CREATE POLICY "Users can create own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid() AND role = 'user');
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.is_admin()) WITH CHECK (id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
CREATE POLICY "Admins can delete profiles" ON public.profiles FOR DELETE TO authenticated USING (public.is_admin());

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, photo_url) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can view events" ON public.events;
CREATE POLICY "Authenticated users can view events" ON public.events FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins can create events" ON public.events;
CREATE POLICY "Admins can create events" ON public.events FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can update events" ON public.events;
CREATE POLICY "Admins can update events" ON public.events FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can delete events" ON public.events;
CREATE POLICY "Admins can delete events" ON public.events FOR DELETE TO authenticated USING (public.is_admin());