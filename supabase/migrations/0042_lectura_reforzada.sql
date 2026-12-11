-- Decisión del usuario (2026-12-11): «lectura reforzada» para extractoras de papel difícil (hoy
-- Lukeoil, papel térmico desteñido). Si la primera lectura (Haiku) duda de un dato VITAL (N° de
-- tiquete, peso neto impreso o fecha) o no lo leyó, se hace una segunda lectura con un modelo más
-- fuerte sobre la misma foto original. El protocolo del 100 % no cambia (ver src/lib/lectura/reforzada.ts).
-- Interruptor: `activa` (true/false) y la lista de extractoras (id). Se cambia a pedido del usuario.
-- Solo agrega una fila de configuración: no cambia tablas ni datos.
insert into configuracion (clave, valor)
select 'lectura_reforzada', jsonb_build_object('activa', true, 'extractoras', jsonb_build_array(id::text), 'modelo', 'claude-sonnet-5-5')
  from extractoras where nombre = 'Lukeoil'
on conflict (clave) do nothing;
