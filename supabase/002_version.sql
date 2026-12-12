-- Control de versión (docs/SINCRONIZACION.md). Se pega una vez en el SQL Editor, después de esquema.sql
-- y antes de publicar la app que lo usa.
begin;

alter table elementos add column version bigint not null default 1;

-- Quien sube dice sobre qué versión trabajó. Si ya no es la actual, la fila no se toca (y no se devuelve).
-- Solo en update: en un upsert, un trigger de insert alteraría EXCLUDED y anularía la comparación.
create function versionar() returns trigger language plpgsql set search_path = '' as
$$
begin
  if new.version <> old.version then return null; end if;
  new.version := old.version + 1;
  return new;
end
$$;
create trigger versionar before update on elementos for each row execute function versionar();

commit;
