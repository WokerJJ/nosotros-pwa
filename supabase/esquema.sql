-- Esquema de la sincronización (docs/SINCRONIZACION.md). Se pega una vez en el SQL Editor de Supabase.
begin;

create table parejas (id uuid primary key default gen_random_uuid());

create table miembros (
  usuario_id uuid primary key references auth.users on delete cascade,
  pareja_id  uuid not null references parejas on delete cascade,
  nombre     text not null check (char_length(nombre) between 1 and 40)
);

create table elementos (
  pareja_id uuid not null references parejas on delete cascade,
  id        text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  tipo      text not null check (tipo in ('plan','fecha','nota','lista','cancion','presupuesto','gasto','aporte','foto')),
  padre_id  text,
  datos     jsonb not null default '{}' check (pg_column_size(datos) < 16384),
  borrado   boolean not null default false,
  cambiado  timestamptz not null default now(),
  primary key (pareja_id, id)
);
create index on elementos (pareja_id, cambiado);

-- La hora la pone el servidor: los relojes de los celulares pueden estar mal.
create function sellar() returns trigger language plpgsql set search_path = '' as
$$ begin new.cambiado := now(); return new; end $$;
create trigger sellar before insert or update on elementos for each row execute function sellar();

-- security definer: evita que la política de miembros se consulte a sí misma.
create function mi_pareja() returns uuid language sql stable security definer set search_path = '' as
$$ select pareja_id from public.miembros where usuario_id = auth.uid() $$;

alter table parejas   enable row level security;
alter table miembros  enable row level security;
alter table elementos enable row level security;

-- Permisos explícitos: nada para anónimos y sin borrado (se marca `borrado`).
revoke all on parejas, miembros, elementos from anon, authenticated;
grant select on parejas, miembros to authenticated;
grant select, insert, update on elementos to authenticated;
revoke all on function mi_pareja() from public, anon;
grant execute on function mi_pareja() to authenticated;

create policy ver_pareja   on parejas   for select to authenticated using (id = mi_pareja());
create policy ver_miembros on miembros  for select to authenticated using (pareja_id = mi_pareja());
create policy ver          on elementos for select to authenticated using (pareja_id = mi_pareja());
create policy crear        on elementos for insert to authenticated with check (pareja_id = mi_pareja());
create policy editar       on elementos for update to authenticated using (pareja_id = mi_pareja()) with check (pareja_id = mi_pareja());

alter publication supabase_realtime add table elementos;

-- Fotos: depósito privado, con la ruta <pareja_id>/<id>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 2097152, array['image/jpeg']);

create policy fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.mi_pareja()::text);
create policy fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.mi_pareja()::text);
create policy fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.mi_pareja()::text);

commit;
