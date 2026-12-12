/**
 * Cruce de pesos (decisión del usuario 2026-12-12, tiquete Palmali 3163): la IA puso la tara (590) como
 * neto y el neto (550) como tara. La resta bruto − tara cuadra igual con los pesos cruzados, así que
 * ese control nunca lo ve. Por eso la IA devuelve el rótulo impreso junto al que leyó cada peso y aquí
 * se verifica que cada número venga de su rótulo. Si no coincide, el peso neto (vital) queda dudoso
 * («Revisar»); nunca se rechaza ni se corrige solo. Sin dependencias (pruebas).
 */
import type { LecturaCruda } from "./tipos";

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Rótulos reales (formatos aprendidos de Palmali, Agrovaspalma, Lukeoil, Oleoflores, Palnorte, Babú Palm).
const ES_NETO = /\bneto\b|total\s*(de\s*)?kilos|\bkilos\s*netos\b/;
const ES_TARA = /\btara\b|salida|vacio|segund/;
const ES_BRUTO = /bruto|entrada|lleno|primer/;

export type RevisionRotulos = { cruce: boolean; brutoDudoso: boolean; nota: string | null };

/** Revisa que neto, tara y bruto vengan cada uno de su rótulo. */
export function revisarRotulos(c: Pick<LecturaCruda, "peso_neto_impreso_kg" | "tara_kg" | "peso_bruto_kg"> & {
  rotulo_peso_neto?: string | null; rotulo_tara?: string | null; rotulo_peso_bruto?: string | null;
}): RevisionRotulos {
  const neto = c.rotulo_peso_neto?.trim() || null;
  const tara = c.rotulo_tara?.trim() || null;
  const bruto = c.rotulo_peso_bruto?.trim() || null;
  const problemas: string[] = [];

  if (c.peso_neto_impreso_kg) {
    if (!neto) problemas.push("la IA no indicó junto a qué rótulo leyó el peso neto");
    else if (!ES_NETO.test(sinTildes(neto))) problemas.push(`el peso neto se leyó junto a «${neto}», que no es un rótulo de neto`);
  }
  if (c.tara_kg && tara) {
    const t = sinTildes(tara);
    if (ES_NETO.test(t)) problemas.push(`la tara se leyó junto a «${tara}», que es el rótulo del neto`);
    else if (!ES_TARA.test(t)) problemas.push(`la tara se leyó junto a «${tara}», que no es un rótulo de tara o salida`);
  }
  const cruce = problemas.length > 0;
  const brutoDudoso = !!c.peso_bruto_kg && !!bruto && (ES_NETO.test(sinTildes(bruto)) || !ES_BRUTO.test(sinTildes(bruto)));
  return {
    cruce,
    brutoDudoso,
    nota: cruce ? `Posible cruce de pesos: ${problemas.join("; ")}. Verifique neto y tara con la foto.` : null,
  };
}
