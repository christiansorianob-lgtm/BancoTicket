-- Corrección autorizada expresamente por el usuario (2026-12-12): 19 tiquetes vigentes de Oleoflores
-- se guardaron con el proveedor cortado «INVERSIONES AGROPALNOR» (Oleoflores imprime el nombre
-- cortado). Se cambia SOLO la columna proveedor al nombre oficial «INVERSIONES AGROPALNORT S.A.S.».
-- Ningún otro dato cambia (pesos, precio, valor, fechas). Cada cambio queda en historial con motivo.
-- Si no son exactamente 19 tiquetes, no se cambia nada.
do $$
declare
  n integer;
  oleoflores uuid;
begin
  select id into oleoflores from extractoras where nombre = 'Oleoflores';
  if oleoflores is null then raise exception 'No se encontró la extractora Oleoflores'; end if;

  select count(*) into n from tiquetes
   where proveedor = 'INVERSIONES AGROPALNOR' and extractora_id = oleoflores and estado = 'vigente';
  if n <> 19 then raise exception 'Se esperaban 19 tiquetes con «INVERSIONES AGROPALNOR» y hay %', n; end if;

  perform fijar_contexto('editar', 'Corrección de proveedor cortado por Oleoflores: «INVERSIONES AGROPALNOR» → «INVERSIONES AGROPALNORT S.A.S.» (autorizada por el usuario 2026-12-12)');
  update tiquetes set proveedor = 'INVERSIONES AGROPALNORT S.A.S.'
   where proveedor = 'INVERSIONES AGROPALNOR' and extractora_id = oleoflores and estado = 'vigente';
  get diagnostics n = row_count;
  if n <> 19 then raise exception 'Se cambiaron % tiquetes en vez de 19', n; end if;
end $$;
