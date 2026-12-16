import { fechaHora, leerFechaTiquete } from "@/lib/fechas";
import { kilosDesdeTexto } from "@/lib/numeros";
import { estandarizarProveedor } from "./proveedores";
import { revisarRotulos } from "./rotulos";
import type { Control, LecturaCruda, ResultadoLectura } from "./tipos";

/** Antigüedad máxima de un tiquete para poder subirlo. */
export const MESES_MAXIMOS = 6;

// Placa: 5 a 7 letras y números, con al menos una letra y un número (ej. "284DAF").
const PLACA = /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{5,7}$/;

/**
 * Campos que, si la IA no está 100 % segura, pasan marcados «Revisar» para la administradora.
 * Los vitales (número, peso neto y fecha) también (decisión del usuario, 2026-10-23): con duda pasan
 * a revisión en vez de rechazarse; solo se rechazan si no se pueden leer.
 */
const OTROS: Record<string, string> = {
  placa: "placa", peso_bruto_kg: "peso bruto", tara_kg: "tara", proveedor: "proveedor",
  conductor: "conductor", bascula: "báscula",
};

/** Nombres con que se guardan los vitales dudosos («Verificar: número, peso neto»). */
const VITALES: Record<string, string> = { numero_tiquete: "número", peso_neto_impreso_kg: "peso neto", fecha_entrada: "fecha" };

export function normalizarPlaca(p: string | null | undefined) {
  const t = (p ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return t || null;
}

/**
 * Valida y normaliza la lectura. Bruto = mayor de los dos pesos y tara = menor,
 * así no importa cómo los rotule cada extractora.
 */
export function aplicarControles(cruda: LecturaCruda, opciones: { placaObligatoria: boolean; completarAnio?: boolean; ahora?: Date; proveedoresOficiales?: readonly string[]; doblePesaje?: boolean }): ResultadoLectura {
  const controles: Control[] = [];
  const add = (nombre: string, ok: boolean, mensaje: string) => controles.push({ nombre, ok, mensaje });

  if (!cruda.es_tiquete) {
    add("Tiquete", false, "La foto no parece un tiquete legible");
    return { ok: false, motivo: "No se reconoce un tiquete en la foto", controles, cruda };
  }

  const numero = (cruda.numero_tiquete ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
  add("Número", numero.length > 0, numero ? `N° ${numero}` : "No se leyó el número de tiquete");

  // Extractoras que imprimen el año cortado (configuracion.extractoras_anio_incompleto): se completa
  // con el año actual y se avisa. La legibilidad del día y el mes se revisa igual que siempre.
  const leida = leerFechaTiquete(cruda.fecha_entrada, { completarAnio: opciones.completarAnio, ahora: opciones.ahora });
  const fecha = leida?.iso ?? null;
  const fechaOk = !!fecha && new Date(fecha).getTime() <= (opciones.ahora ?? new Date()).getTime() + 36e5;
  const notaFecha = fechaOk && leida?.anioCompletado != null
    ? `Año completado con ${leida.anioCompletado}: el tiquete imprime solo «${leida.anioImpreso}»` : null;
  add("Fecha", fechaOk, fechaOk ? (notaFecha ? `Fecha válida · ${notaFecha}` : "Fecha válida") : `Fecha no válida: "${cruda.fecha_entrada ?? ""}"`);
  const dudososIA = new Set(cruda.campos_dudosos ?? []);
  const vitalesDudosos: string[] = [];
  // Fecha dudosa: pasa a revisión. Se revisa antes del límite de 6 meses para que una fecha mal
  // leída no parezca un tiquete viejo: la administradora la confirma con la foto.
  const fechaDudosa = fechaOk && dudososIA.has("fecha_entrada");
  if (fechaDudosa) vitalesDudosos.push(VITALES.fecha_entrada);

  // Decisión del usuario: un tiquete de más de 6 meses es síntoma de fraude y no se puede subir.
  const limite = new Date(opciones.ahora ?? new Date());
  limite.setMonth(limite.getMonth() - MESES_MAXIMOS);
  const pareceViejo = fechaOk && new Date(fecha!).getTime() < limite.getTime();
  if (pareceViejo && fechaDudosa) {
    controles.push({ nombre: "Periodo permitido", ok: true, dudoso: true,
      mensaje: `La fecha leída (${fechaHora(fecha)}) tiene más de ${MESES_MAXIMOS} meses, pero no es 100 % segura: la administradora la confirma` });
  } else if (pareceViejo) {
    add("Periodo permitido", false, `El tiquete es de ${fechaHora(fecha)}: tiene más de ${MESES_MAXIMOS} meses`);
    return { ok: false, motivo: `Se leyó la fecha ${fechaHora(fecha)}: el tiquete tiene más de ${MESES_MAXIMOS} meses`, controles, cruda, fueraDePeriodo: true };
  }

  const a = kilosDesdeTexto(cruda.peso_bruto_kg);
  const b = kilosDesdeTexto(cruda.tara_kg);
  const pesosOk = a !== null && b !== null;
  add("Formato de pesos", pesosOk, pesosOk ? "Pesos en kilos enteros" : "No se leyeron bien los pesos");

  const bruto = pesosOk ? Math.max(a!, b!) : 0;
  const tara = pesosOk ? Math.min(a!, b!) : 0;
  const neto = bruto - tara;
  if (pesosOk && neto <= 0) add("Bruto y tara", false, "El peso bruto debe ser mayor que la tara");

  // Número y peso neto (neto × precio = valor del tiquete): si no se leyeron, no pasa; si la IA
  // duda de un dígito, pasan a revisión de la administradora con la duda que explicó la IA.
  if (numero && dudososIA.has("numero_tiquete")) vitalesDudosos.push(VITALES.numero_tiquete);
  // El N° y la fecha se muestran en ámbar (pasan, pero con duda).
  for (const c of controles) if ((c.nombre === "Número" && vitalesDudosos.includes("número")) || (c.nombre === "Fecha" && fechaDudosa)) c.dudoso = true;
  // El peso neto que vale es el IMPRESO (con él se cobra), no la resta.
  const netoImpreso = kilosDesdeTexto(cruda.peso_neto_impreso_kg);
  if (netoImpreso === null || netoImpreso <= 0) {
    add("Peso neto legible", false, "No se pudo leer el peso neto impreso");
  } else if (dudososIA.has("peso_neto_impreso_kg")) {
    vitalesDudosos.push(VITALES.peso_neto_impreso_kg);
    controles.push({ nombre: "Peso neto", ok: true, dudoso: true, mensaje: `Peso neto ${netoImpreso.toLocaleString("es-CO")} kg (no 100 % seguro)` });
  } else {
    add("Peso neto", true, `Peso neto ${netoImpreso.toLocaleString("es-CO")} kg`);
  }
  // Doble pesaje (decisión del usuario 2026-12-16, configuracion.extractoras_doble_pesaje, hoy Oleoflores):
  // si «Total kilos» es distinto del «Peso neto», se cobra TOTAL KILOS. Nunca automático: el tiquete va a
  // «Revisar» (peso neto como vital dudoso) con el aviso para que la administradora lo confirme con la foto.
  const totalKilos = kilosDesdeTexto(cruda.total_kilos_kg ?? null);
  const doblePesaje = !!opciones.doblePesaje && netoImpreso !== null && netoImpreso > 0 && totalKilos !== null && totalKilos > 0 && totalKilos !== netoImpreso;
  const netoCobrado = doblePesaje ? totalKilos! : netoImpreso;
  const notaDoblePesaje = doblePesaje
    ? `Doble pesaje: Peso neto ${netoImpreso!.toLocaleString("es-CO")} kg y Total kilos ${totalKilos!.toLocaleString("es-CO")} kg son distintos; se cobra Total kilos (${totalKilos!.toLocaleString("es-CO")} kg). Verifíquelo con la foto antes de aprobar.`
    : null;
  if (doblePesaje) {
    if (!vitalesDudosos.includes(VITALES.peso_neto_impreso_kg)) vitalesDudosos.push(VITALES.peso_neto_impreso_kg);
    const c = controles.find((x) => x.nombre === "Peso neto");
    if (c) c.dudoso = true;
    controles.push({ nombre: "Doble pesaje", ok: true, dudoso: true, mensaje: notaDoblePesaje! });
  } else if (opciones.doblePesaje && totalKilos !== null && dudososIA.has("total_kilos_kg") && !vitalesDudosos.includes(VITALES.peso_neto_impreso_kg)) {
    // Total kilos es vital en estas extractoras: si la IA duda de un dígito, también a «Revisar».
    vitalesDudosos.push(VITALES.peso_neto_impreso_kg);
  }
  // Cruce de pesos (tiquete 3163): cada peso debe venir de su rótulo. Si no, el neto queda dudoso.
  const rotulos = revisarRotulos(cruda);
  if (netoImpreso !== null && netoImpreso > 0 && rotulos.cruce) {
    if (!vitalesDudosos.includes(VITALES.peso_neto_impreso_kg)) vitalesDudosos.push(VITALES.peso_neto_impreso_kg);
    const c = controles.find((x) => x.nombre === "Peso neto");
    if (c) c.dudoso = true;
    controles.push({ nombre: "Rótulos de los pesos", ok: true, dudoso: true, mensaje: rotulos.nota! });
  }

  // Filtro 2: los demás campos dudosos no detienen el tiquete; pasan marcados e informados para
  // que la administradora decida.
  const dudosos = new Set([...vitalesDudosos, ...[...dudososIA].filter((c) => OTROS[c]).map((c) => OTROS[c])]);
  if (rotulos.cruce) dudosos.add(OTROS.tara_kg);
  if (rotulos.brutoDudoso) dudosos.add(OTROS.peso_bruto_kg);
  // La resta bruto − tara es solo informativa (decisión del usuario): bruto y tara se toman como
  // se leen y nunca se dan por confirmados porque la resta cuadre. Si no da el neto impreso,
  // se marcan para que la administradora los revise.
  if (pesosOk && netoImpreso !== null && netoImpreso > 0) {
    if (netoImpreso === neto) {
      add("Bruto − tara = neto impreso", true, "La resta bruto − tara da el neto impreso (informativo)");
    } else {
      dudosos.add(OTROS.peso_bruto_kg); dudosos.add(OTROS.tara_kg);
      controles.push({ nombre: "Bruto − tara = neto impreso", ok: true, dudoso: true,
        mensaje: `La resta bruto − tara (${neto}) no da el neto impreso (${netoImpreso}): revisar bruto y tara` });
    }
  }
  const placa = normalizarPlaca(cruda.placa);
  if (placa) {
    if (!PLACA.test(placa)) dudosos.add("placa");
    controles.push({ nombre: "Placa", ok: true, mensaje: `Placa ${placa}`, dudoso: dudosos.has("placa") });
  } else if (opciones.placaObligatoria) {
    dudosos.add("placa");
    controles.push({ nombre: "Placa", ok: true, dudoso: true, mensaje: "No se leyó la placa" });
  }

  // Proveedor (decisión del usuario 2026-11-25): se guarda con el nombre oficial de
  // configuracion.proveedores_oficiales (sin prefijos «SAF - »/«IND - » ni variaciones de puntos). Si no
  // está en la lista, se guarda como venga y se avisa. Si no se leyó, se marca; si la IA dudó de
  // alguna letra, ya viene en los dudosos.
  const { nombre: proveedor, nuevo: proveedorNuevo, terminacion } = estandarizarProveedor(cruda.proveedor, opciones.proveedoresOficiales ?? []);
  // Terminación mal impresa (Lukeoil, «GAP» por «SAS»): se guarda el oficial, pero a «Revisar».
  const notaProveedor = terminacion ? `Proveedor: terminación «${terminacion}» leída como S.A.S. (se leyó «${cruda.proveedor?.trim()}»)` : null;
  if (notaProveedor) {
    dudosos.add(OTROS.proveedor);
    controles.push({ nombre: "Proveedor", ok: true, dudoso: true, mensaje: `${notaProveedor}. La administración lo revisa.` });
  }
  if (proveedorNuevo) {
    controles.push({ nombre: "Proveedor", ok: true, mensaje: `Proveedor nuevo (no está en la lista oficial): ${proveedor}. La administración lo revisa.` });
  }
  if (!proveedor) {
    dudosos.add(OTROS.proveedor);
    controles.push({ nombre: "Proveedor", ok: true, dudoso: true, mensaje: "No se leyó el proveedor" });
  }

  if (vitalesDudosos.length > 0) {
    controles.push({ nombre: "Datos vitales", ok: true, dudoso: true,
      mensaje: `No 100 % seguros: ${vitalesDudosos.join(", ")}${cruda.observaciones ? ` (${cruda.observaciones})` : ""}. La administradora los revisará con la foto antes de aprobar.` });
  }
  const otros = [...dudosos].filter((d) => !vitalesDudosos.includes(d));
  if (otros.length > 0) {
    controles.push({ nombre: "Certeza", ok: true, dudoso: true, mensaje: `Otros datos no 100 % seguros: ${otros.join(", ")}. La administradora los revisará con la foto.` });
  }

  const fallos = controles.filter((c) => !c.ok);
  if (fallos.length > 0) {
    return { ok: false, motivo: fallos.map((f) => f.mensaje).join(". "), controles, cruda };
  }
  return {
    ok: true,
    controles,
    cruda,
    dudosos: [...dudosos],
    // Lo que explicó la IA de sus dudas en los datos vitales, para mostrárselo a la administradora.
    notaIA: vitalesDudosos.length > 0 ? [cruda.observaciones?.trim(), rotulos.cruce ? rotulos.nota : null, notaDoblePesaje].filter(Boolean).join(" ") || null : null,
    notaFecha,
    notaProveedor,
    notaDoblePesaje,
    datos: {
      numero,
      fecha_entrada: fecha!,
      peso_bruto_kg: bruto,
      tara_kg: tara,
      // Con doble pesaje se cobra Total kilos (va a «Revisar»).
      neto_impreso_kg: netoCobrado,
      placa,
      conductor: cruda.conductor?.trim() || null,
      proveedor,
      bascula: cruda.bascula?.trim() || null,
    },
  };
}
