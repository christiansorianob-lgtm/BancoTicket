/**
 * Estandarizar el nombre del PROVEEDOR de un tiquete (decisión del usuario 2026-11-25; sin IA y sin
 * dependencias: servidor, navegador y pruebas). Lista de nombres oficiales en
 * configuracion.proveedores_oficiales (migración 0038).
 *  - Quita los prefijos «SAF - » e «IND - » (Oleoflores los antepone).
 *  - Compara solo letras y números, sin tildes ni mayúsculas, y con la terminación de la sociedad
 *    cortada o no («S.A.S», «S.A.S.», «SAS», «S»: Oleoflores corta el final del nombre).
 *  - Terminación mal impresa (decisión del usuario 2026-12-12, Lukeoil imprime mal la S: «SOCIEDAD
 *    AGROVASPALMA GAP» en vez de «SAS»): si el nombre leído es el núcleo oficial EXACTO más UNA sola
 *    palabra de hasta 3 letras, se toma el oficial, pero se avisa (`terminacion`) para que la
 *    administración lo revise.
 *  - Nombre cortado (decisión del usuario 2026-12-12, Oleoflores imprime «INVERSIONES AGROPALNOR»):
 *    si el leído es el COMIENZO exacto del núcleo de UN solo oficial y le faltan como mucho 3 letras,
 *    se toma ese oficial sin marcar «Revisar» (es un corte fijo de la impresora, no una duda).
 */

/** Letras que puede faltar al final de un nombre cortado. */
const MAX_CORTE = 3;

const PREFIJO = /^\s*(SAF|IND)\s*[-–—:]\s*/i;

/** Solo letras y números en mayúscula, sin tildes. */
const clave = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** El nombre sin la terminación «SAS» (o «SA»): el núcleo con que se compara. */
const nucleo = (k: string) => k.replace(/(SAS|SA)$/, "");

/** Quita los prefijos «SAF - » / «IND - » y los espacios de más. */
export const sinPrefijo = (t: string) => t.replace(PREFIJO, "").trim().replace(/\s+/g, " ");

/**
 * Oficial que corresponde al leído, o null. Coincide si, sin prefijo, tiene el mismo núcleo y lo que
 * sigue es parte de «SAS» (completa, cortada o ausente). Si no, se acepta una terminación mal impresa
 * (una sola palabra de hasta 3 letras después del núcleo exacto) y se devuelve en `terminacion`.
 */
export function coincidenciaProveedor(leido: string | null | undefined, oficiales: readonly string[]): { oficial: string; terminacion: string | null } | null {
  if (!leido) return null;
  const limpio = sinPrefijo(leido);
  const k = clave(limpio);
  if (!k) return null;
  for (const oficial of oficiales) {
    const n = nucleo(clave(oficial));
    if (n && k.startsWith(n) && "SAS".startsWith(k.slice(n.length))) return { oficial, terminacion: null };
  }
  const cortados = oficiales.filter((o) => {
    const n = nucleo(clave(o));
    return n.length > k.length && n.length - k.length <= MAX_CORTE && n.startsWith(k);
  });
  if (cortados.length === 1) return { oficial: cortados[0], terminacion: null };
  const palabras = limpio.split(" ");
  if (palabras.length < 2) return null;
  const ultima = palabras[palabras.length - 1];
  const kUltima = clave(ultima);
  const kResto = clave(palabras.slice(0, -1).join(" "));
  if (kUltima.length < 1 || kUltima.length > 3 || !kResto) return null;
  for (const oficial of oficiales) {
    if (kResto === nucleo(clave(oficial))) return { oficial, terminacion: ultima };
  }
  return null;
}

export function proveedorOficial(leido: string | null | undefined, oficiales: readonly string[]): string | null {
  return coincidenciaProveedor(leido, oficiales)?.oficial ?? null;
}

/**
 * Lo que se guarda: el nombre oficial si coincide; si no, el leído sin prefijo. `nuevo` = no está en
 * la lista. `terminacion`: la terminación mal impresa que se tomó como «S.A.S.» (para avisar).
 */
export function estandarizarProveedor(leido: string | null | undefined, oficiales: readonly string[]): { nombre: string | null; nuevo: boolean; terminacion?: string } {
  const limpio = leido ? sinPrefijo(leido) : "";
  if (!limpio) return { nombre: null, nuevo: false };
  const c = coincidenciaProveedor(limpio, oficiales);
  if (!c) return { nombre: limpio, nuevo: oficiales.length > 0 };
  return c.terminacion ? { nombre: c.oficial, nuevo: false, terminacion: c.terminacion } : { nombre: c.oficial, nuevo: false };
}
