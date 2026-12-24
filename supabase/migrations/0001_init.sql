-- Havenmark Appointments: first schema.
-- Every table belongs to a workspace (one business). Row Level Security means people
-- only see their own. The public booking page never reads the database directly: the
-- server does it with the secret key, so signed-out visitors have no access at all.

create extension if not exists btree_gist with schema extensions;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My business',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on public.workspace_members (user_id);

create table public.booking_pages (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  title text not null check (length(title) between 1 and 120),
  intro text not null default '' check (length(intro) <= 600),
  accent text not null default '#0F3A6B' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  is_open boolean not null default false,
  tz text not null default 'America/New_York',
  -- Seven entries, Sunday first: {"on": true, "from": "09:00", "to": "17:00"}
  hours jsonb not null,
  buffer_min int not null default 15 check (buffer_min between 0 and 240),
  notice_hours int not null default 12 check (notice_hours between 0 and 720),
  ahead_days int not null default 60 check (ahead_days between 1 and 180),
  max_per_day int not null default 0 check (max_per_day between 0 and 50),
  days_off date[] not null default '{}'
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  description text not null default '' check (length(description) <= 300),
  minutes int not null default 30 check (minutes between 5 and 480),
  place text not null default '' check (length(place) <= 200),
  meet boolean not null default false,          -- make a Google Meet link for each booking
  questions jsonb not null default '[]',        -- [{id, label, kind, required, options}]
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.services (workspace_id, position);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  service_name text not null,
  place text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) between 3 and 254),
  answers jsonb not null default '[]',          -- [{label, value}], as asked at the time
  visitor_tz text not null default 'America/New_York',
  status text not null default 'booked' check (status in ('booked','cancelled')),
  manage_token text not null unique,            -- the client's private "change it" link
  google_event_id text,
  google_calendar_id text,
  meet_url text,
  sync_error text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Two people pressing Book at the same moment: the database lets only one through.
  constraint no_double_booking exclude using gist
    (workspace_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'booked')
);
create index on public.bookings (workspace_id, starts_at);
create index on public.bookings (service_id);

-- One Google Calendar connection per business. Sign-ins are encrypted by the app
-- first, and only the server's secret key can read this table.
create table public.google_connections (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  account_email text,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  check_calendars text[] not null default '{primary}',
  add_to_calendar text not null default 'primary',
  invite_client boolean not null default true,
  include_answers boolean not null default true,
  two_way boolean not null default true,
  last_error text,
  synced_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.is_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()));
$$;

-- New sign-up: a workspace, a closed booking page and one starter service.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare ws uuid; biz text;
begin
  biz := left(coalesce(nullif(trim(new.raw_user_meta_data->>'firm_name'), ''), 'My business'), 120);
  insert into public.workspaces (name) values (biz) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id) values (ws, new.id);
  insert into public.booking_pages (workspace_id, slug, title, hours) values (ws,
    'book-' || left(replace(gen_random_uuid()::text, '-', ''), 10), biz,
    (select jsonb_agg(jsonb_build_object('on', d between 1 and 5, 'from', '09:00', 'to', '17:00') order by d) from generate_series(0, 6) d));
  insert into public.services (workspace_id, name, description, place)
    values (ws, 'Intro call', 'A quick first conversation', 'Phone');
  return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.booking_pages enable row level security;
alter table public.services enable row level security;
alter table public.bookings enable row level security;
alter table public.google_connections enable row level security; -- no policies: server only

create policy "members read" on public.workspaces for select to authenticated using (public.is_member(id));
create policy "members update" on public.workspaces for update to authenticated using (public.is_member(id)) with check (public.is_member(id));
create policy "own membership" on public.workspace_members for select to authenticated using (user_id = (select auth.uid()));
create policy "members read" on public.booking_pages for select to authenticated using (public.is_member(workspace_id));
create policy "members update" on public.booking_pages for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy "members all" on public.services for all to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy "members all" on public.bookings for all to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

revoke all on all tables in schema public from anon, authenticated;
grant select, update on public.workspaces, public.booking_pages to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update, delete on public.services, public.bookings to authenticated;
grant all on all tables in schema public to service_role;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated, service_role;
