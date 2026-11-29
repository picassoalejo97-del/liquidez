-- Permisos explícitos sobre la tabla (algunos proyectos nuevos de Supabase no los
-- otorgan por defecto). Las reglas RLS de 0001 siguen limitando cada usuario a su fila.
grant select, insert, update, delete on table public.user_data to authenticated;
revoke all on table public.user_data from anon;
