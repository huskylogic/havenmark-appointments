-- Zoom is offered only to accounts we turn it on for, until Zoom reviews the app.
alter table public.workspaces add column zoom boolean not null default false;
update public.workspaces set zoom = true where id in (select workspace_id from public.zoom_connections);
-- People can rename their business and use sample data, but not switch Zoom on themselves.
revoke update on public.workspaces from anon, authenticated;
grant update (name, is_demo) on public.workspaces to authenticated;
