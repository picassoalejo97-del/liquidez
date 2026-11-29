-- Datos de cada usuario de Liquidez: un documento JSON por usuario.
-- Cada usuario solo puede leer y escribir su propia fila (Row Level Security).

create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  schema_version integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

create policy "user_data: leer la propia fila" on public.user_data
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "user_data: crear la propia fila" on public.user_data
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "user_data: modificar la propia fila" on public.user_data
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "user_data: borrar la propia fila" on public.user_data
  for delete to authenticated using ((select auth.uid()) = user_id);

-- La fecha de actualización la pone siempre el servidor.
create or replace function public.user_data_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch before insert or update on public.user_data
  for each row execute function public.user_data_touch();

-- Permite que un usuario elimine su propia cuenta (y, por cascada, sus datos).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
