/**
 * Lectura reforzada (decisión del usuario 2026-12-11, migración 0042): para las extractoras de
 * configuracion.lectura_reforzada (hoy Lukeoil, papel térmico desteñido), si la primera lectura duda
 * de un dato VITAL (N° de tiquete, peso neto impreso o fecha de entrada) o no lo leyó, se hace una
 * segunda lectura con un modelo más fuerte sobre la MISMA foto original. Sin dependencias (pruebas).
 *
 * El protocolo del 100 % no se afloja: se usa la segunda lectura, pero un vital que la segunda deja
 * dudoso sigue dudoso («Revisar»), y si las dos lecturas están seguras de un vital pero dicen cosas
 * distintas, ese vital queda dudoso y la nota muestra los dos valores.
 */
import { interpretarFechaTiquete } from "@/lib/fechas";
import { kilosDesdeTexto } from "@/lib/numeros";
import type { LecturaCruda } from "./tipos";
import { revisarRotulos } from "./rotulos";

export type ConfigReforzada = { activa: boolean; extractoras: string[]; modelo: string };

const VITALES = ["numero_tiquete", "peso_neto_impreso_kg", "fecha_entrada"] as const;
type Vital = (typeof VITALES)[number];
const NOMBRE: Record<Vital, string> = { numero_tiquete: "número", peso_neto_impreso_kg: "peso neto", fecha_entrada: "fecha" };

/** El valor de un vital normalizado para comparar (null si no se puede interpretar). */
function normal(c: LecturaCruda, v: Vital): string | null {
  const t = c[v];
  if (!t) return null;
  if (v === "numero_tiquete") return t.toUpperCase().replace(/[^A-Z0-9-]/g, "") || null;
  if (v === "peso_neto_impreso_kg") { const k = kilosDesdeTexto(t); return k == null ? null : String(k); }
  return interpretarFechaTiquete(t);
}

/** ¿Hace falta la segunda lectura? Solo si es tiquete y algún vital quedó dudoso o sin leer. */
export function necesitaReforzada(c: LecturaCruda | null): boolean {
  if (!c?.es_tiquete) return false;
  // Un posible cruce de pesos (rótulos que no coinciden) también deja dudoso el peso neto.
  return VITALES.some((v) => c.campos_dudosos.includes(v) || normal(c, v) == null) || revisarRotulos(c).cruce;
}

/** Une las dos lecturas: manda la reforzada, con las reglas de arriba para los vitales. */
export function combinarLecturas(primera: LecturaCruda, reforzada: LecturaCruda): { cruda: LecturaCruda; nota: string } {
  if (!reforzada.es_tiquete) return { cruda: primera, nota: "Lectura reforzada: no reconoció el tiquete; se dejó la primera lectura." };
  const dudosos = new Set(reforzada.campos_dudosos);
  const distintos: string[] = [];
  for (const v of VITALES) {
    const a = normal(primera, v), b = normal(reforzada, v);
    const seguraPrimera = a != null && !primera.campos_dudosos.includes(v);
    const seguraReforzada = b != null && !reforzada.campos_dudosos.includes(v);
    if (seguraPrimera && seguraReforzada && a !== b) {
      dudosos.add(v);
      distintos.push(`${NOMBRE[v]}: «${primera[v]}» o «${reforzada[v]}»`);
    }
  }
  const observaciones = [reforzada.observaciones, distintos.length ? `Las dos lecturas no coinciden en ${distintos.join("; ")}` : null].filter(Boolean).join(". ") || null;
  const cruda: LecturaCruda = {
    ...reforzada,
    // La extractora ya se identificó con la primera lectura.
    extractora: primera.extractora, extractora_impresa: primera.extractora_impresa ?? reforzada.extractora_impresa, nit_extractora: primera.nit_extractora ?? reforzada.nit_extractora,
    campos_dudosos: [...dudosos],
    observaciones,
  };
  const quedan = VITALES.filter((v) => dudosos.has(v) || normal(reforzada, v) == null).map((v) => NOMBRE[v]);
  return { cruda, nota: quedan.length ? `Lectura reforzada: sigue dudoso ${quedan.join(", ")}` : "Lectura reforzada: datos vitales confirmados" };
}
