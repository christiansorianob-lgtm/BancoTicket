"use client";
import { AlertTriangle } from "lucide-react";
import { FormAccion } from "@/components/form-accion";
import { CampoPrecio } from "@/components/campo-precio";
import { asignarPrecioBloque } from "../acciones";

const n = (x: number) => x.toLocaleString("es-CO");

/**
 * Precio en bloque: «lo que ve es lo que se cambia» (decisión del usuario 2026-12-09). Se aplica a los
 * tiquetes que muestra la lista con TODOS sus filtros (fechas, extractora, comprador, proveedor, N° de
 * tiquete) y el check «Solo sin precio» del filtro: marcado, solo a los sin precio; desmarcado, a todos
 * los que se ven, y advierte en rojo cuántos ya tenían precio. El aviso Sí / No dice el número exacto.
 * Desde el 2026-12-12 el check viene desmarcado y este recuadro siempre abierto (decisión del usuario).
 */
export function PrecioBloque({ filtros, soloSinPrecio, sinPrecio, conPrecio }: {
  filtros: { desde: string; hasta: string; extractora: string; comprador: string; proveedor: string; numero: string };
  soloSinPrecio: boolean; sinPrecio: number; conPrecio: number;
}) {
  const total = soloSinPrecio ? sinPrecio : sinPrecio + conPrecio;
  const cambia = !soloSinPrecio && conPrecio > 0;
  return (
    <details className="tarjeta" open>
      <summary className="cursor-pointer font-bold text-profundo">Asignar precio en bloque a los tiquetes de este filtro</summary>
      <p className="mt-2 text-sm text-suave">
        Se aplica a los <b className="text-texto">{n(total)}</b> tiquete(s) que muestra el filtro (todas las páginas, no solo esta)
        {soloSinPrecio ? ", todos sin precio." : `: ${n(sinPrecio)} sin precio y ${n(conPrecio)} con precio.`}
      </p>
      {cambia && (
        <p className="mt-2 flex items-start gap-2 rounded-lg border-2 border-error bg-error-suave p-2 text-sm font-bold text-error" role="alert">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          Atención: {n(conPrecio)} tiquete(s) de este filtro ya tienen precio y también se les cambiará. Revíselos antes de aplicar; si solo quiere los que no tienen precio, marque «Solo sin precio» y pulse Filtrar.
        </p>
      )}
      {total === 0 ? <p className="mt-3 text-sm font-semibold text-suave">No hay tiquetes para asignar precio con este filtro.</p> : (
        <FormAccion accion={asignarPrecioBloque} boton="Aplicar precio" className="mt-3" textoSi="Sí, asignar precio"
          confirmarCon={(datos) => {
            const precio = String(datos.get("precio") ?? "").trim();
            if (!precio) return null; // el servidor responde «Escriba un precio…»
            return (
              <div className="space-y-2 text-sm">
                <p className="font-semibold text-profundo">Se asignará $ {precio} por tonelada a <b>{n(total)}</b> tiquete(s){soloSinPrecio ? " sin precio" : ""}.</p>
                {cambia && (
                  <p className="flex items-start gap-2 rounded-lg bg-error-suave p-2 font-bold text-error">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
                    Atención: {n(conPrecio)} de ellos ya tienen precio y se les CAMBIARÁ.
                  </p>
                )}
                <p>¿Continuar?</p>
              </div>
            );
          }}>
          {Object.entries(filtros).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <input type="hidden" name="solo_sin_precio" value={soloSinPrecio ? "1" : "0"} />
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoPrecio name="precio" />
            <label><span className="etiqueta">Motivo (opcional)</span><input name="motivo" className="campo" /></label>
          </div>
        </FormAccion>
      )}
    </details>
  );
}
