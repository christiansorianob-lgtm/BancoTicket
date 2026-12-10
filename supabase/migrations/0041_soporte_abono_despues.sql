-- Decisión del usuario (2026-12-10), solo módulo de facturas: el soporte (foto o PDF) de un abono se
-- puede adjuntar en cualquier momento después de registrarlo, si el abono no lo tiene. Una vez puesto
-- NO se cambia (sin reemplazo, como los soportes de los anticipos). Solo abonos VIGENTES y solo la
-- administración. Queda constancia en fact_auditoria (accion 'soporte').
-- Solo AGREGA una función: no cambia ningún registro al aplicarse.
create function fact_poner_soporte_abono(p_id uuid, p_ruta text) returns void
language plpgsql security definer set search_path = public as $$
declare
  a fact_abonos;
begin
  if not es_admin() then raise exception 'Solo la administración'; end if;
  if coalesce(p_ruta, '') !~ '^abonos/' then raise exception 'Ruta de soporte no válida'; end if;
  select * into a from fact_abonos where id = p_id for update;
  if not found then raise exception 'El abono no existe'; end if;
  if a.estado <> 'VIGENTE' then raise exception 'Solo se puede adjuntar soporte a un abono vigente'; end if;
  if a.soporte_path is not null then raise exception 'Este abono ya tiene soporte: no se cambia'; end if;
  update fact_abonos set soporte_path = p_ruta where id = p_id;
  insert into fact_auditoria (entidad, entidad_id, accion, motivo) values ('abono', p_id, 'soporte', 'Soporte adjuntado después del registro');
end;
$$;
revoke execute on function fact_poner_soporte_abono(uuid, text) from public, anon;
grant execute on function fact_poner_soporte_abono(uuid, text) to authenticated;
