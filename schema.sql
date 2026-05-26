-- Schemas for the Budget Management App

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Regionals Table
create table if not exists public.regionals (
    id uuid default uuid_generate_v4() primary key,
    name text not null,
    access_code text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Missions Table
create table if not exists public.missions (
    id uuid default uuid_generate_v4() primary key,
    regional_id uuid references public.regionals(id) on delete cascade,
    name text not null,
    access_code text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Sectors Table
create table if not exists public.sectors (
    id uuid default uuid_generate_v4() primary key,
    mission_id uuid references public.missions(id) on delete cascade,
    name text not null,
    description text,
    access_code text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Users Profile Table (linked to auth.users)
create table if not exists public.profiles (
    id uuid references auth.users on delete cascade primary key,
    email text unique not null,
    display_name text,
    photo_url text,
    role text check (role in ('admin', 'regional_coordinator', 'mission_coordinator', 'sector_coordinator', 'user')) default 'user',
    regional_id uuid references public.regionals(id),
    mission_id uuid references public.missions(id),
    allowed_sectors uuid[] default '{}'::uuid[],
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 5. Events Table
create table if not exists public.events (
    id uuid default uuid_generate_v4() primary key,
    sector_id uuid references public.sectors(id) on delete cascade not null,
    name text not null,
    date text,
    year integer not null,
    type text check (type in ('Evento', 'Setor', 'event', 'regular')) default 'Evento',
    items jsonb default '[]'::jsonb,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 6. Transactions Table
create table if not exists public.transactions (
    id uuid default uuid_generate_v4() primary key,
    sector_id uuid references public.sectors(id) on delete cascade not null,
    date text not null,
    description text not null,
    amount numeric not null,
    type text check (type in ('entrada', 'saída', 'revenue', 'expense')) not null,
    account text check (account in ('Banco', 'Dinheiro', 'bank', 'cash')) not null,
    receipt_url text,
    event_id uuid references public.events(id) on delete set null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 7. Access Codes Table
create table if not exists public.access_codes (
    id text primary key, -- Use custom string for code
    type text check (type in ('regional', 'mission', 'sector')) not null,
    target_id uuid not null,
    usage_limit integer default 100,
    used_count integer default 0,
    created_by uuid references auth.users,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security
alter table public.regionals enable row level security;
alter table public.missions enable row level security;
alter table public.sectors enable row level security;
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.transactions enable row level security;
alter table public.access_codes enable row level security;

-- 8. Helper Functions
create or replace function public.is_admin()
returns boolean as $$
declare
  is_admin_user boolean;
begin
  -- Check if user has admin role in profiles
  select (role = 'admin') into is_admin_user
  from public.profiles 
  where id = auth.uid();
  
  if is_admin_user then
    return true;
  end if;

  -- Fallback to email check in JWT
  return (auth.jwt() ->> 'email') in ('barbosma3@gmail.com');
end;
$$ language plpgsql security definer;

-- 9. Helper Functions for RLS (Bypassing infinite recursion)
create or replace function public.auth_user_role()
returns text as $$
declare
  user_role text;
begin
  select role into user_role from public.profiles where id = auth.uid();
  return coalesce(user_role, 'user');
end;
$$ language plpgsql security definer;

create or replace function public.auth_user_regional()
returns uuid as $$
declare
  reg_id uuid;
begin
  select regional_id into reg_id from public.profiles where id = auth.uid();
  return reg_id;
end;
$$ language plpgsql security definer;

create or replace function public.auth_user_mission()
returns uuid as $$
declare
  miss_id uuid;
begin
  select mission_id into miss_id from public.profiles where id = auth.uid();
  return miss_id;
end;
$$ language plpgsql security definer;

create or replace function public.auth_user_allowed_sectors()
returns uuid[] as $$
declare
  sectors uuid[];
begin
  select allowed_sectors into sectors from public.profiles where id = auth.uid();
  return coalesce(sectors, '{}'::uuid[]);
end;
$$ language plpgsql security definer;

-- RPC to join a sector/mission/regional with code
create or replace function public.join_with_code(code_val text)
returns json as $$
declare
    target_type text;
    target_uid uuid;
    found_code record;
    v_mission_id uuid;
    v_regional_id uuid;
begin
    select * into found_code from public.access_codes where upper(id) = upper(code_val);
    
    if not found then
        return json_build_object('success', false, 'message', 'Código inválido');
    end if;
    
    if found_code.used_count >= found_code.usage_limit then
        return json_build_object('success', false, 'message', 'Limite de uso atingido');
    end if;

    target_type := found_code.type;
    target_uid := found_code.target_id;

    if target_type = 'regional' then
        update public.profiles 
        set regional_id = target_uid, 
            mission_id = null, -- Reset mission if switching regional
            role = case when role in ('admin') then role else 'regional_coordinator' end
        where id = auth.uid();
    elsif target_type = 'mission' then
        -- Find regional for this mission
        select regional_id into v_regional_id from public.missions where id = target_uid;
        
        update public.profiles 
        set mission_id = target_uid, 
            regional_id = coalesce(v_regional_id, regional_id),
            role = case when role in ('admin', 'regional_coordinator') then role else 'mission_coordinator' end
        where id = auth.uid();
    elsif target_type = 'sector' then
        -- Find mission and regional for this sector to maintain hierarchy
        select mission_id into v_mission_id from public.sectors where id = target_uid;
        if v_mission_id is not null then
            select regional_id into v_regional_id from public.missions where id = v_mission_id;
        end if;

        update public.profiles 
        set allowed_sectors = array_append(array_remove(coalesce(allowed_sectors, '{}'::uuid[]), target_uid), target_uid), 
            mission_id = coalesce(mission_id, v_mission_id), 
            regional_id = coalesce(regional_id, v_regional_id),
            role = case when role in ('admin', 'regional_coordinator', 'mission_coordinator') then role else 'sector_coordinator' end
        where id = auth.uid();
    end if;

    update public.access_codes set used_count = used_count + 1 where id = found_code.id;

    return json_build_object('success', true, 'message', 'Vinculado com sucesso!');
end;
$$ language plpgsql security definer;

-- 10. Row Level Security Policies (REVISED)

-- Drop existing policies to avoid conflicts
do $$
declare
    pol record;
begin
    for pol in (select policyname, tablename from pg_policies where schemaname = 'public')
    loop
        execute format('drop policy %I on %I', pol.policyname, pol.tablename);
    end loop;
end $$;

-- Regionals
create policy "regionals_all_admin" on public.regionals for all using (public.is_admin());
create policy "regionals_read_all" on public.regionals for select using (true);

-- Missions
create policy "missions_all_admin" on public.missions for all using (public.is_admin());
create policy "missions_read_all" on public.missions for select using (true);
create policy "missions_coord_manage" on public.missions for insert with check (
    public.auth_user_role() = 'regional_coordinator' and public.auth_user_regional() = regional_id
);
create policy "missions_coord_update" on public.missions for all using (
    public.auth_user_role() = 'regional_coordinator' and public.auth_user_regional() = regional_id
);

-- Sectors
create policy "sectors_all_admin" on public.sectors for all using (public.is_admin());
create policy "sectors_read_all" on public.sectors for select using (true);
create policy "sectors_coord_manage" on public.sectors for all using (
    (public.auth_user_role() = 'regional_coordinator' and exists(select 1 from public.missions m where m.id = mission_id and m.regional_id = public.auth_user_regional()))
    OR 
    (public.auth_user_role() = 'mission_coordinator' and public.auth_user_mission() = mission_id)
);

-- Profiles
create policy "profiles_all_admin" on public.profiles for all using (public.is_admin());
create policy "profiles_read_all" on public.profiles for select using (
    auth.uid() = id OR 
    (public.auth_user_role() = 'regional_coordinator' and public.auth_user_regional() = regional_id) OR
    (public.auth_user_role() = 'mission_coordinator' and public.auth_user_mission() = mission_id)
);
create policy "profiles_update_self" on public.profiles for update using (auth.uid() = id);
create policy "profiles_coord_manage" on public.profiles for update using (
    (public.auth_user_role() = 'regional_coordinator' and public.auth_user_regional() = regional_id and role in ('mission_coordinator', 'sector_coordinator', 'user')) OR
    (public.auth_user_role() = 'mission_coordinator' and public.auth_user_mission() = mission_id and role in ('sector_coordinator', 'user'))
);

-- Events
create policy "events_all_admin" on public.events for all using (public.is_admin());
create policy "events_read_all" on public.events for select using (true);
create policy "events_manage_regional" on public.events for all using (
    public.auth_user_role() = 'regional_coordinator' AND 
    exists(
        select 1 from public.sectors s 
        join public.missions m on s.mission_id = m.id 
        where s.id = sector_id and m.regional_id = public.auth_user_regional()
    )
);
create policy "events_manage_mission" on public.events for all using (
    public.auth_user_role() = 'mission_coordinator' AND 
    exists(
        select 1 from public.sectors s 
        where s.id = sector_id and s.mission_id = public.auth_user_mission()
    )
);
create policy "events_manage_sector" on public.events for all using (
    public.auth_user_role() = 'sector_coordinator' AND 
    sector_id = any(public.auth_user_allowed_sectors())
);

-- Transactions
create policy "transactions_all_admin" on public.transactions for all using (public.is_admin());
create policy "transactions_read_all" on public.transactions for select using (true);
create policy "transactions_manage_regional" on public.transactions for all using (
    public.auth_user_role() = 'regional_coordinator' AND 
    exists(
        select 1 from public.sectors s 
        join public.missions m on s.mission_id = m.id 
        where s.id = sector_id and m.regional_id = public.auth_user_regional()
    )
);
create policy "transactions_manage_mission" on public.transactions for all using (
    public.auth_user_role() = 'mission_coordinator' AND 
    exists(
        select 1 from public.sectors s 
        where s.id = sector_id and s.mission_id = public.auth_user_mission()
    )
);
create policy "transactions_manage_sector" on public.transactions for all using (
    public.auth_user_role() = 'sector_coordinator' AND 
    sector_id = any(public.auth_user_allowed_sectors())
);

-- Access Codes
create policy "access_codes_all_admin" on public.access_codes for all using (public.is_admin());
create policy "access_codes_read_auth" on public.access_codes for select using (true);
create policy "access_codes_coord_manage" on public.access_codes for all using (
    public.auth_user_role() in ('regional_coordinator', 'mission_coordinator')
);

-- 11. Bootstrap Admin Profiles
insert into public.profiles (id, email, role)
select id, email, 'admin'
from auth.users
where email in ('barbosma3@gmail.com')
on conflict (id) do update set role = 'admin';

-- 11. Enable Realtime
begin;
  drop publication if exists supabase_realtime;
  create publication supabase_realtime;
commit;
alter publication supabase_realtime add table public.regionals, public.missions, public.sectors, public.profiles, public.events, public.transactions, public.access_codes;

-- trigger for profiles

-- Insert trigger for profiles
create or replace function public.handle_new_user()
returns trigger as $$
begin
    insert into public.profiles (id, email, display_name, photo_url, role)
    values (
        new.id, 
        new.email, 
        new.raw_user_meta_data->>'full_name', 
        new.raw_user_meta_data->>'avatar_url',
        case 
            when new.email in ('barbosma3@gmail.com') then 'admin'
            else 'user'
        end
    );
    return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute procedure public.handle_new_user();
