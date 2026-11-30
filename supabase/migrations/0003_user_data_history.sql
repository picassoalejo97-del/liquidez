-- Historial de versiones de los datos de cada usuario: antes de cada cambio o
-- borrado de su fila en user_data, se guarda la versión anterior. Se conservan las
-- últimas 30 versiones por usuario. Cada usuario solo puede leer su propio historial.
--
-- Ejecutar una vez en Supabase → SQL Editor.

create table if not exists public.user_data_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  data jsonb not null,
  version_updated_at timestamptz not null,
  saved_at timestamptz not null default now(),
  reason text not null
);

create index if not exists user_data_history_user_idx on public.user_data_history (user_id, saved_at desc);

alter table public.user_data_history enable row level security;

drop policy if exists "user_data_history: leer el propio" on public.user_data_history;
create policy "user_data_history: leer el propio" on public.user_data_history
  for select to authenticated using ((select auth.uid()) = user_id);

grant select on table public.user_data_history to authenticated;
revoke all on table public.user_data_history from anon;

create or replace function public.user_data_keep_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Si se está eliminando la cuenta (borrado en cascada), no se guarda historial.
  if tg_op = 'DELETE' and not exists (select 1 from auth.users where id = old.user_id) then
    return old;
  end if;
  insert into public.user_data_history (user_id, data, version_updated_at, reason)
  values (old.user_id, old.data, old.updated_at, lower(tg_op));
  -- Conservar solo las últimas 30 versiones de este usuario.
  delete from public.user_data_history h
  where h.user_id = old.user_id
    and h.id not in (
      select id from public.user_data_history
      where user_id = old.user_id
      order by saved_at desc, id desc
      limit 30
    );
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists user_data_keep_history on public.user_data;
create trigger user_data_keep_history before update or delete on public.user_data
  for each row execute function public.user_data_keep_history();
