-- Prueba de acceso: cada persona ve solo lo suyo. Crea datos de mentira y los descarta (rollback).
-- Si algo falla, se detiene con un error que dice qué. Si todo va bien, devuelve 'OK'.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@prueba.test'),
  ('00000000-0000-0000-0000-00000000000c', 'c@prueba.test');
insert into parejas (id) values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
insert into miembros values
  ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'A'),
  ('00000000-0000-0000-0000-00000000000c', '22222222-2222-2222-2222-222222222222', 'C');

-- A escribe en su pareja
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
insert into elementos (pareja_id, id, tipo) values ('11111111-1111-1111-1111-111111111111', 'p1', 'plan');

do $$ begin
  assert (select count(*) from elementos) = 1, 'A debe ver su elemento';
  assert (select count(*) from miembros) = 1, 'A no debe ver miembros ajenos';
  begin
    insert into elementos (pareja_id, id, tipo) values ('22222222-2222-2222-2222-222222222222', 'x', 'plan');
    raise exception 'A escribió en otra pareja';
  exception when insufficient_privilege then null; end;
  begin
    delete from elementos;
    raise exception 'se pudo borrar';
  exception when insufficient_privilege then null; end;
end $$;

-- Control de versión (002_version.sql): lo escrito sobre una versión vieja no entra.
do $$ declare n int; begin
  update elementos set datos = '{"t":"nuevo"}', version = 1 where id = 'p1';
  get diagnostics n = row_count;
  assert n = 1 and (select version from elementos where id = 'p1') = 2, 'una escritura al día debe entrar y sumar 1';
  update elementos set datos = '{"t":"viejo"}', version = 1 where id = 'p1';
  get diagnostics n = row_count;
  assert n = 0, 'entró una escritura vieja';
  -- Igual por el camino que usa la app (upsert).
  insert into elementos (pareja_id, id, tipo, version) values ('11111111-1111-1111-1111-111111111111', 'p1', 'plan', 1)
    on conflict (pareja_id, id) do update set datos = excluded.datos, version = excluded.version;
  get diagnostics n = row_count;
  assert n = 0, 'entró un upsert viejo';
  insert into elementos (pareja_id, id, tipo, version) values ('11111111-1111-1111-1111-111111111111', 'p1', 'plan', 2)
    on conflict (pareja_id, id) do update set datos = excluded.datos, version = excluded.version;
  get diagnostics n = row_count;
  assert n = 1 and (select version from elementos where id = 'p1') = 3, 'un upsert al día debe entrar';
end $$;

-- Fotos: cada quien solo en la carpeta de su pareja.
do $$ begin
  insert into storage.objects (bucket_id, name) values ('fotos', '11111111-1111-1111-1111-111111111111/f1.jpg');
  assert (select count(*) from storage.objects where bucket_id = 'fotos' and name like '11111111%') = 1, 'A debe ver su foto';
  begin
    insert into storage.objects (bucket_id, name) values ('fotos', '22222222-2222-2222-2222-222222222222/x.jpg');
    raise exception 'A subió a la carpeta de otra pareja';
  exception when insufficient_privilege then null; end;
end $$;

-- C (tercero) no ve ni cambia lo de A
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';
do $$ declare n int; begin
  assert (select count(*) from elementos) = 0, 'un tercero ve datos ajenos';
  assert (select count(*) from storage.objects where bucket_id = 'fotos' and name like '11111111%') = 0, 'un tercero ve fotos ajenas';
  update elementos set borrado = true;
  get diagnostics n = row_count;
  assert n = 0, 'un tercero cambió datos ajenos';
end $$;

-- Sin sesión no hay acceso
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  begin
    perform 1 from elementos;
    raise exception 'un anónimo pudo leer';
  exception when insufficient_privilege then null; end;
end $$;

-- Se descarta todo; si algo falló antes, el script se detiene y no llega al OK.
rollback;
select 'OK' as resultado;
