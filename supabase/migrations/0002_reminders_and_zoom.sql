-- Email reminders and Zoom.

alter table public.booking_pages
  add column remind_day boolean not null default true,
  add column remind_hour boolean not null default true,
  add column reply_to text not null default '' check (length(reply_to) <= 254);
update public.booking_pages p set reply_to = coalesce(u.email, '')
  from public.workspace_members m join auth.users u on u.id = m.user_id where m.workspace_id = p.workspace_id;

-- How the appointment happens: in person or by phone, or a video link we create.
alter table public.services add column video text not null default 'none' check (video in ('none','meet','zoom'));
update public.services set video = 'meet' where meet;

alter table public.bookings
  add column zoom_meeting_id text,
  add column scheduled_at timestamptz not null default now(),  -- when this time was picked
  add column reminded_day_at timestamptz,
  add column reminded_hour_at timestamptz,
  add column reminder_error text;
create index on public.bookings (starts_at) where status = 'booked';

-- One Zoom connection per business, encrypted and server only, like Google's.
create table public.zoom_connections (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  account_email text,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  last_error text,
  created_at timestamptz not null default now()
);
alter table public.zoom_connections enable row level security; -- no policies: server only
revoke all on public.zoom_connections from anon, authenticated;
grant all on public.zoom_connections to service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare ws uuid; biz text;
begin
  biz := left(coalesce(nullif(trim(new.raw_user_meta_data->>'firm_name'), ''), 'My business'), 120);
  insert into public.workspaces (name) values (biz) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id) values (ws, new.id);
  insert into public.booking_pages (workspace_id, slug, title, reply_to, hours) values (ws,
    'book-' || left(replace(gen_random_uuid()::text, '-', ''), 10), biz, coalesce(new.email, ''),
    (select jsonb_agg(jsonb_build_object('on', d between 1 and 5, 'from', '09:00', 'to', '17:00') order by d) from generate_series(0, 6) d));
  insert into public.services (workspace_id, name, description, place)
    values (ws, 'Intro call', 'A quick first conversation', 'Phone');
  return new;
end; $$;
