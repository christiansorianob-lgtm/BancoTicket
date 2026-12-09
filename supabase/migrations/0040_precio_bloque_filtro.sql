-- Decisión del usuario (2026-12-09): el precio en bloque de «Tiquetes y precios» se aplica EXACTAMENTE
-- a los tiquetes que muestra el filtro de la lista («lo que ve es lo que se cambia»): fechas de entrada
-- (día de Colombia), extractora, comprador, proveedor (exacto, o sin proveedor), N° de tiquete
-- (contiene, sin distinguir mayúsculas) y «Solo sin precio».
-- Solo AGREGA una función nueva: `asignar_precio_bloque` no se modifica y queda de respaldo. No cambia
-- ningún registro al aplicarse. Cada precio asignado queda en el historial (fijar_contexto('precio')).
create function asignar_precio_bloque_filtro(
  p_precio numeric, p_desde date, p_hasta date, p_extractora uuid, p_comprador uuid,
  p_proveedor text, p_sin_proveedor boolean, p_numero text, p_solo_sin_precio boolean, p_motivo text
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
  num text := nullif(replace(replace(btrim(coalesce(p_numero, '')), '%', ''), '_', ''), '');
begin
  if not es_admin() then raise exception 'Solo un administrador puede fijar precios'; end if;
  if p_precio is null or p_precio <= 0 then raise exception 'Precio inválido'; end if;

  perform fijar_contexto('precio', p_motivo);
  update tiquetes
     set precio_tonelada = p_precio, precio_asignado_por = auth.uid(), precio_asignado_en = now()
   where estado = 'vigente'
     and (p_desde is null or (fecha_entrada at time zone 'America/Bogota')::date >= p_desde)
     and (p_hasta is null or (fecha_entrada at time zone 'America/Bogota')::date <= p_hasta)
     and (p_extractora is null or extractora_id = p_extractora)
     and (p_comprador is null or comprador_id = p_comprador)
     and (not coalesce(p_sin_proveedor, false) or proveedor is null)
     and (nullif(p_proveedor, '') is null or proveedor = p_proveedor)
     and (num is null or numero ilike '%' || num || '%')
     and (not coalesce(p_solo_sin_precio, true) or precio_tonelada is null);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function asignar_precio_bloque_filtro(numeric, date, date, uuid, uuid, text, boolean, text, boolean, text) from public, anon;
grant execute on function asignar_precio_bloque_filtro(numeric, date, date, uuid, uuid, text, boolean, text, boolean, text) to authenticated;
