-- Decisión del usuario (2026-12-16): en Oleoflores puede haber DOBLE PESAJE. Se nota porque «Peso neto»
-- y «Total kilos» son distintos (ej. N° 1000076454: Peso neto 6.960, Total kilos 2.960); en ese caso el
-- neto que se cobra es TOTAL KILOS. Para las extractoras de esta lista, si los dos valores difieren, la
-- app toma Total kilos y manda el tiquete a «Revisar» (no es automático) con el aviso «Doble pesaje».
-- La lista guarda los id de las extractoras. Solo agrega una fila de configuración: no cambia tablas ni datos.
insert into configuracion (clave, valor)
select 'extractoras_doble_pesaje', jsonb_build_array(id::text) from extractoras where nombre = 'Oleoflores'
on conflict (clave) do nothing;
