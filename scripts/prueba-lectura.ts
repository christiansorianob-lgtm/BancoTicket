// Prueba rápida de normalización con los formatos reales del documento: npx tsx scripts/prueba-lectura.ts
import { formatoDetalleExtracto, kilosDesdeTexto, montoDesdeTexto } from "../src/lib/numeros";
import { antiguedad, interpretarFechaTiquete, leerFechaTiquete } from "../src/lib/fechas";
import { aplicarControles } from "../src/lib/lectura/controles";
import { LecturaCruda } from "../src/lib/lectura/tipos";
import { textoSaldo } from "../src/lib/saldo";
import { sonParecidos } from "../src/lib/lectura/parecidos";
import { estandarizarProveedor } from "../src/lib/lectura/proveedores";
import { combinarLecturas, necesitaReforzada } from "../src/lib/lectura/reforzada";
import { revisarRotulos } from "../src/lib/lectura/rotulos";
import { varianzaLaplaciano } from "../src/lib/camara/nitidez";
import { armarCuenta } from "../src/lib/informes/movimientos";
import { ajustarLectura, completarNit, completarPrecio, digitoVerificacion, fallasFactura, tipoReal, validarFactura } from "../src/lib/facturas/validar";
import { comprobarFactura, TARIFAS_POR_TIPO_PREDETERMINADAS } from "../src/lib/facturas/comprobacion";
import { clasificarFactura } from "../src/lib/facturas/tipos";
import { facturaDesde, numeroEnCampo } from "../src/lib/facturas/formulario";
import { formatearMonto, montoEnLetras, textoMonto } from "../src/lib/monto";

let fallos = 0;
const igual = (nombre: string, real: unknown, esperado: unknown) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log(`${ok ? "OK " : "MAL"} ${nombre}: ${JSON.stringify(real)}${ok ? "" : ` (esperado ${JSON.stringify(esperado)})`}`);
};

igual("anticipo negativo", montoDesdeTexto("-2.000.000", { negativo: true }), -2000000);
igual("negativo con $ y guion largo", montoDesdeTexto("−$ 1.500.000", { negativo: true }), -1500000);
igual("precio negativo no se acepta", montoDesdeTexto("-1.000"), null);
igual("admin: saldo positivo", textoSaldo(5000000, "admin").titulo, "Saldo a mi favor");
igual("admin: saldo negativo", textoSaldo(-2000000, "admin").titulo, "Le debo");
igual("comprador: saldo positivo", textoSaldo(5000000, "comprador").titulo, "Debo");
igual("comprador: saldo negativo", textoSaldo(-2000000, "comprador").titulo, "Me deben");

// Facturas de venta: validaciones y comprobación de cálculos con las 4 facturas reales, y tipo real del archivo.
const fac = (numero: string, kilos: number, precio: number | null, subtotal: number, iva: number, retefuente: number, total: number, reteiva = 0) => ({
  numero_factura: numero, cufe: "x", emisor_razon_social: "E", emisor_nit: "1", extractora_razon_social: "X", extractora_nit: "2",
  fecha_emision: "2026-10-19", fecha_vencimiento: "2026-10-20", periodo_desde: "2026-10-06", periodo_hasta: "2026-10-19",
  kilos, precio_kilo: precio, subtotal, iva, retefuente, reteiva, reteica: 0, total_a_pagar: total,
  iva_pct: null as number | null, retefuente_pct: null as number | null, reteiva_pct: null as number | null, reteica_pct: null as number | null,
  descripcion: null as string | null, tipo: null as "FRUTA" | "COMISION" | "OTRO" | null });
const todasOk = (d: Parameters<typeof validarFactura>[0]) => fallasFactura(completarPrecio(d), TARIFAS_POR_TIPO_PREDETERMINADAS).length === 0;
const calculoOk = (d: Parameters<typeof validarFactura>[0], nombre: string) => comprobarFactura(completarPrecio(d), TARIFAS_POR_TIPO_PREDETERMINADAS).find((c) => c.nombre === nombre)?.ok;
igual("factura FEIA 669 cuadra (solo ReteIVA)", todasOk(fac("FEIA 669", 186670, 730, 136269100, 6813455, 0, 142060536.75, 1022018.25)), true);
igual("factura GLFE 8 cuadra (precio calculado; ReteFuente y ReteIVA)", todasOk(fac("GLFE 8", 11690, null, 8241450, 412072.5, 123621.75, 8468089.87, 61810.88)), true);
igual("factura GLFE 7 cuadra (solo ReteFuente)", todasOk(fac("GLFE 7", 22300, 664, 14807200, 740360, 222108, 15325452)), true);
igual("precio por kilo calculado", completarPrecio(fac("GLFE 8", 11690, null, 8241450, 0, 0, 0)).precio_kilo, 705);
igual("total que no cuadra: falla", calculoOk(fac("FEIA 669", 186670, 730, 136269100, 6813455, 0, 136269100, 1022018.25), "Total a pagar"), false);
igual("IVA que no es el 5 %: falla", calculoOk(fac("GLFE 7", 22300, 664, 14807200, 740000, 222108, 15325092), "IVA"), false);
igual("ReteFuente que no es el 1,5 %: falla", calculoOk(fac("GLFE 7", 22300, 664, 14807200, 740360, 222000, 15325560), "ReteFuente"), false);
igual("kilos × precio que no da el subtotal: falla", calculoOk(fac("GLFE 7", 22300, 700, 14807200, 740360, 222108, 15325452), "Subtotal"), false);
// Porcentaje impreso (2026-11-10): FEIA 673 es comisión con IVA 19 % y ReteIVA 15 %; la fruta lleva IVA 5 %.
const feia673 = fac("FEIA 673", 3152610, 25, 78815250, 14974897.5, 0, 91543912.87, 2246234.63);
igual("FEIA 673 (comisión) con IVA 19 % y ReteIVA 15 % impresos: cuadra", todasOk({ ...feia673, iva_pct: 19, reteiva_pct: 15 }), true);
igual("FEIA 673 sin porcentaje leído: coincide con la tarifa del 19 %", todasOk(feia673), true);
igual("FEPA 12 (fruta) con IVA 5 % impreso: cuadra", todasOk({ ...fac("FEPA 12", 692540, 678, 469542120, 23477106, 7043131.80, 482454528.30, 3521565.90), iva_pct: 5, retefuente_pct: 1.5, reteiva_pct: 15 }), true);
igual("IVA impreso 19 % pero el valor es del 5 %: falla", calculoOk({ ...fac("GLFE 7", 22300, 664, 14807200, 740360, 222108, 15325452), iva_pct: 19 }, "IVA"), false);
igual("IVA impreso 12 % (no permitido): falla", calculoOk({ ...fac("X", 1000, 100, 100000, 12000, 0, 112000), iva_pct: 12 }, "IVA"), false);
igual("IVA del 12 % sin porcentaje leído: no coincide con ninguna tarifa", calculoOk(fac("X", 1000, 100, 100000, 12000, 0, 112000), "IVA"), false);
// Tarifas por tipo (2026-11-10): comisión ReteFuente 11 %, fruta 1,5 %; una retención en 0 no se aplicó.
const comision = (rf: number, rfPct: number | null, tipo: "COMISION" | "FRUTA" | null = "COMISION") => ({ ...fac("C 1", 1000000, 25, 25000000, 4750000, rf, 25000000 + 4750000 - rf - 712500, 712500), iva_pct: 19, retefuente_pct: rfPct, reteiva_pct: 15, tipo });
igual("Comisión con ReteFuente 11 % impresa: cuadra", todasOk(comision(2750000, 11)), true);
igual("Comisión con ReteFuente 11 % sin porcentaje leído: cuadra", todasOk(comision(2750000, null)), true);
igual("Comisión sin ReteFuente (la empresa no la cobra): cuadra", todasOk(comision(0, null)), true);
igual("Comisión con ReteFuente del 1,5 %: falla (para comisión es 11 %)", calculoOk(comision(375000, 1.5), "ReteFuente"), false);
igual("Marcada como Fruta pero con IVA 19 %: falla", calculoOk(comision(2750000, 11, "FRUTA"), "IVA"), false);
// Transporte (2026-11-24): FEPA 18, Palmali a Palnorte: 288.050 × $ 40, sin IVA, ReteFuente 1 %.
const fepa18 = { ...fac("FEPA 18", 288050, 40, 11522000, 0, 115220, 11406780), descripcion: "Transporte de Carga por Carretera del 01 al 19 de nov-2026", retefuente_pct: 1 };
igual("FEPA 18: la app propone Transporte", clasificarFactura(fepa18), "TRANSPORTE");
igual("FEPA 18 como Transporte: todo coincide", todasOk({ ...fepa18, tipo: "TRANSPORTE" as const }), true);
igual("FEPA 18 sin porcentaje leído: coincide (1 %)", todasOk({ ...fepa18, retefuente_pct: null, tipo: "TRANSPORTE" as const }), true);
igual("FEPA 18 marcada como Fruta: falla el IVA", calculoOk({ ...fepa18, tipo: "FRUTA" as const }, "IVA"), false);
igual("«transporte de fruta de palma» es Transporte", clasificarFactura({ descripcion: "SERVICIO DE TRANSPORTE DE FRUTA DE PALMA", iva_pct: null, iva: 0, subtotal: 1 }), "TRANSPORTE");
igual("flete es Transporte", clasificarFactura({ descripcion: "Flete Tibú - Palnorte", iva_pct: null, iva: 0, subtotal: 1 }), "TRANSPORTE");
igual("comisión sigue siendo Comisión", clasificarFactura({ descripcion: "COMISION POR ABASTECIMIENTO DE FRUTA", iva_pct: 19, iva: 1, subtotal: 1 }), "COMISION");
igual("fruta sigue siendo Fruta", clasificarFactura({ descripcion: "FRUTA DE PALMA DE ACEITE DEL 01 AL 15 DE NOVIEMBRE 2026", iva_pct: 5, iva: 1, subtotal: 1 }), "FRUTA");
igual("FEPA 17 (fruta) cuadra", todasOk({ ...fac("FEPA 17", 135980, 690.8, 93934984, 4696749.2, 1409024.76, 96518196.06, 704512.38), tipo: "FRUTA" as const }), true);
// Formato «Solución Gratuita DIAN» (2026-11-10): FESA-180 de Agrovaspalma, NIT sin dígito de verificación
// y «Total factura» antes de retenciones.
igual("dígito de verificación de SAF (901253217)", digitoVerificacion("901253217"), 5);
igual("dígito de verificación de GL Palma (902081862)", digitoVerificacion("902081862"), 0);
igual("NIT sin dígito se completa", completarNit("901253217"), "901.253.217-5");
igual("NIT con guion no cambia", completarNit("901.253.217-5"), "901.253.217-5");
igual("NIT de 10 dígitos no cambia", completarNit("9012532175"), "9012532175");
const fesa180 = { ...fac("FESA-180", 21730, 25, 543250, 103217.5, 59757.5, 646467.5, 15482.63), emisor_nit: "901666764", extractora_nit: "901253217", iva_pct: 19, tipo: "COMISION" as const };
const ajustada = ajustarLectura(fesa180);
igual("FESA-180: total a pagar = total − retenciones", ajustada.datos.total_a_pagar, 571227.37);
igual("FESA-180: NIT del cliente completado", ajustada.datos.extractora_nit, "901.253.217-5");
igual("FESA-180: NIT del emisor completado", ajustada.datos.emisor_nit, "901.666.764-5");
igual("FESA-180: 3 avisos", ajustada.avisos.length, 3);
igual("FESA-180 ajustada cuadra (comisión)", todasOk(ajustada.datos), true);
igual("factura con Total a pagar correcto no se ajusta", ajustarLectura(fac("GLFE 7", 22300, 664, 14807200, 740360, 222108, 15325452)).avisos.length, 0);
igual("factura sin retenciones no se ajusta", ajustarLectura(fac("X", 1000, 100, 100000, 5000, 0, 105000)).datos.total_a_pagar, 105000);
igual("FEIA 673 como Comisión (sin ReteFuente): cuadra", todasOk({ ...feia673, iva_pct: 19, reteiva_pct: 15, tipo: "COMISION" }), true);
igual("FEPA 12 como Compra de fruta (ReteFuente 1,5 %): cuadra", todasOk({ ...fac("FEPA 12", 692540, 678, 469542120, 23477106, 7043131.80, 482454528.30, 3521565.90), tipo: "FRUTA" }), true);
igual("falta el CUFE: falla", validarFactura({ ...fac("A", 1, 1, 1, 0, 0, 1), cufe: null }).find((v) => v.nombre === "Campos completos")?.ok, false);
igual("formulario: número colombiano", facturaDesde((k) => ({ total_a_pagar: "142.060.536,75", kilos: "186.670" } as Record<string, string>)[k]).total_a_pagar, 142060536.75);
igual("formulario: retenciones vacías = 0", [facturaDesde(() => "").retefuente, facturaDesde(() => "").reteiva, facturaDesde(() => "").reteica], [0, 0, 0]);
igual("factura FEPA 12 cuadra (ReteFuente y ReteIVA separadas)", todasOk(fac("FEPA 12", 692540, 678, 469542120, 23477106, 7043131.80, 482454528.30, 3521565.90)), true);
igual("FEPA 12: si falta la ReteIVA no cuadra", todasOk(fac("FEPA 12", 692540, 678, 469542120, 23477106, 7043131.80, 482454528.30, 0)), false);
igual("formulario: ida y vuelta", montoDesdeTexto(numeroEnCampo(8468089.87)), 8468089.87);
igual("tipo real: pdf / jpeg / png / webp / otro", [
  tipoReal(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])), tipoReal(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])),
  tipoReal(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), tipoReal(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
  tipoReal(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))], ["pdf", "jpeg", "png", "webp", null]);

// Antigüedad del tiquete (días de Colombia).
const hoyP = new Date("2026-10-23T20:00:00-05:00");
igual("antigüedad: mismo día", antiguedad("2026-10-23T06:00:00-05:00", hoyP).texto, "hoy");
igual("antigüedad: días", antiguedad("2026-10-20T16:09:00-05:00", hoyP).texto, "hace 3 días");
igual("antigüedad: meses y días", antiguedad("2026-08-18T10:00:00-05:00", hoyP), { texto: "hace 2 meses y 5 días", meses: 2 });
igual("antigüedad: meses exactos", antiguedad("2026-04-23T10:00:00-05:00", hoyP).texto, "hace 6 meses");
igual("antigüedad: cruza fin de mes", antiguedad("2026-09-30T10:00:00-05:00", hoyP).texto, "hace 23 días");
igual("antigüedad: 1 mes y 1 día", antiguedad("2026-09-22T23:30:00-05:00", hoyP).texto, "hace 1 mes y 1 día");

// Monto del anticipo mientras se escribe y en letras.
igual("formato: miles", formatearMonto("2500000"), "2.500.000");
igual("formato: negativo con decimales", formatearMonto("-2500000,567"), "-2.500.000,56");
igual("formato: puntos escritos a mano", formatearMonto("5.0000.00"), "5.000.000");
igual("formato: coma sola", formatearMonto(",5"), "0,5");
igual("formato: se entiende igual al enviar", montoDesdeTexto(formatearMonto("-2500000,5"), { negativo: true }), -2500000.5);
igual("texto monto", [textoMonto(5000000), textoMonto(-2000000.5)], ["$ 5.000.000", "−$ 2.000.000,50"]);
igual("letras: millones", montoEnLetras(2500000), "Dos millones quinientos mil pesos");
igual("letras: millón exacto", montoEnLetras(-1000000), "Un millón de pesos");
igual("letras: compuesto", montoEnLetras(86796710), "Ochenta y seis millones setecientos noventa y seis mil setecientos diez pesos");
igual("letras: veintiún mil", montoEnLetras(21100), "Veintiún mil cien pesos");
igual("letras: mil millones", montoEnLetras(1001000000), "Mil un millones de pesos");
igual("letras: centavos", montoEnLetras(150.5), "Ciento cincuenta pesos con cincuenta centavos");

// Reporte «Tiquetes y anticipos»: orden por fecha de registro y saldo acumulado.
const tq = (id: string, cargado_en: string, valor: number | null) => ({ id, cargado_en, extractora: "Babú Palm", numero: id, fecha_entrada: cargado_en, peso_neto_t: 1, precio_tonelada: valor, valor });
const cuenta = armarCuenta(
  [tq("t1", "2026-10-01T10:00:00-05:00", 100), tq("t2", "2026-10-03T10:00:00-05:00", 300), tq("t3", "2026-10-06T10:00:00-05:00", null)],
  [{ id: "a1", confirmado_en: "2026-10-05T09:00:00-05:00", monto: 200, nota: null }, { id: "a0", confirmado_en: "2026-09-30T09:00:00-05:00", monto: -50, nota: null }],
);
igual("cuenta: orden por fecha", cuenta.movimientos.map((m) => m.id), ["a0", "t1", "t2", "a1", "t3"]);
igual("cuenta: saldo acumulado", cuenta.movimientos.map((m) => m.saldo), [-50, -150, -450, -250, -250]);
igual("cuenta: sin precio no mueve el saldo", [cuenta.sinPrecio, cuenta.movimientos[4].observacion], [1, "Sin precio aún"]);
igual("cuenta: anticipo negativo", cuenta.movimientos[0].detalle, "Saldo a favor del comprador");
igual("cuenta: totales", [cuenta.totalTiquetes, cuenta.totalAnticipos, cuenta.saldoFinal], [400, 150, -250]);
const periodo = armarCuenta(
  [tq("t1", "2026-10-01T10:00:00-05:00", 100), tq("t2", "2026-10-03T10:00:00-05:00", 300)],
  [{ id: "a1", confirmado_en: "2026-10-05T09:00:00-05:00", monto: 200, nota: "Transferencia" }],
  "2026-10-02", "2026-10-04",
);
igual("cuenta: periodo con saldo inicial", [periodo.saldoInicial, periodo.movimientos.map((m) => m.id), periodo.saldoFinal], [-100, ["t2"], -400]);

igual("2,070", kilosDesdeTexto("2,070"), 2070);
igual("Lukeoil 7,990 Kg", kilosDesdeTexto("7,990 Kg"), 7990);
igual("con punto final 7,990 kg.", kilosDesdeTexto("7,990 kg."), 7990);
igual("26.500", kilosDesdeTexto("26.500"), 26500);
igual("10680", kilosDesdeTexto("10680"), 10680);
igual("17.500 kg", kilosDesdeTexto("17.500 kg"), 17500);
igual("2,07 (no entero)", kilosDesdeTexto("2,07"), null);
igual("monto 1.500.000", montoDesdeTexto("1.500.000"), 1500000);
igual("monto 850000", montoDesdeTexto("850000"), 850000);
igual("monto 1.234,50", montoDesdeTexto("1.234,50"), 1234.5);

igual("Palnorte", interpretarFechaTiquete("27 de julio de 2026 10:15"), "2026-07-27T10:15:00-05:00");
igual("Agrovaspalma", interpretarFechaTiquete("2026-10-13 9:41:42 AM"), "2026-10-13T09:41:42-05:00");
igual("BabiPalm", interpretarFechaTiquete("07/10/2026 8:23:59 a. m."), "2026-10-07T08:23:59-05:00");
igual("BabiPalm pm", interpretarFechaTiquete("07/10/2026 1:05:00 p. m."), "2026-10-07T13:05:00-05:00");
igual("Oleoflores", interpretarFechaTiquete("14-octubre-2026 08:34:30"), "2026-10-14T08:34:30-05:00");
igual("Lukeoil", interpretarFechaTiquete("08-09-2026 13:27:50"), "2026-09-08T13:27:50-05:00");
igual("fecha inválida", interpretarFechaTiquete("31/02/2026"), null);

const base = { es_tiquete: true, numero_tiquete: "402909", fecha_entrada: "27 de julio de 2026", placa: "TKL-482", conductor: null, proveedor: "INVERSIONES AGROPALNORT S.A.S.", bascula: null, observaciones: "", extractora_impresa: "Babú Palm", nit_extractora: "901249632", extractora: "Babú Palm", rotulo_peso_bruto: "PESOS (Kg) - fila ENTRADA", rotulo_tara: "PESOS (Kg) - fila SALIDA", rotulo_peso_neto: "PESO NETO (Kg)", total_kilos_kg: null, campos_dudosos: [] as LecturaCruda["campos_dudosos"] };
// Proveedores oficiales (2026-11-25, migración 0038): todas las variantes guardadas hoy.
// 0039: se quitó «CONSORCIO AGROPALMA» (era una mala lectura de un tiquete borroso).
const OFICIALES = ["GL PALMA ASOCIADOS S.A.S.", "INVERSIONES AGROPALNORT S.A.S.", "OLEUM FOODS S.A.S.", "PALMALI ASOCIADOS S.A.S.", "SOCIEDAD AGROVASPALMA S.A.S."];
for (const [leido, oficial] of [
  ["GL PALMA ASOCIADOS S.A.S.", "GL PALMA ASOCIADOS S.A.S."],
  ["IND - SOCIEDAD AGROVASPALMA S", "SOCIEDAD AGROVASPALMA S.A.S."],
  ["INVERSIONES AGROPALNORT S.A.S", "INVERSIONES AGROPALNORT S.A.S."],
  ["INVERSIONES AGROPALNORT S.A.S.", "INVERSIONES AGROPALNORT S.A.S."],
  ["OLEUM FOODS S.A.S", "OLEUM FOODS S.A.S."],
  ["PALMALI ASOCIADOS SAS", "PALMALI ASOCIADOS S.A.S."],
  ["SAF - GL PALMA ASOCIADOS S.A.S", "GL PALMA ASOCIADOS S.A.S."],
  ["SAF - SOCIEDAD AGROVASPALMA S", "SOCIEDAD AGROVASPALMA S.A.S."],
  ["SOCIEDAD AGROVASPALMA S.A.S.", "SOCIEDAD AGROVASPALMA S.A.S."],
  ["SOCIEDAD AGROVASPALMA SAS", "SOCIEDAD AGROVASPALMA S.A.S."],
  ["  palmali  asociados ", "PALMALI ASOCIADOS S.A.S."],
]) igual(`proveedor «${leido}» → oficial`, estandarizarProveedor(leido, OFICIALES), { nombre: oficial, nuevo: false });
igual("«CONSORCIO AGROPALMA SAS» ya no es oficial: se avisa como nuevo", estandarizarProveedor("CONSORCIO AGROPALMA SAS", OFICIALES), { nombre: "CONSORCIO AGROPALMA SAS", nuevo: true });
igual("proveedor que no está en la lista: se guarda sin prefijo y avisa", estandarizarProveedor("SAF - AGRICOLA LA ESPERANZA S.A.S", OFICIALES), { nombre: "AGRICOLA LA ESPERANZA S.A.S", nuevo: true });
igual("sin lista oficial: se guarda como venga, sin aviso", estandarizarProveedor("OLEUM FOODS S.A.S", []), { nombre: "OLEUM FOODS S.A.S", nuevo: false });
igual("proveedor vacío o solo prefijo: no leído", estandarizarProveedor("SAF - ", OFICIALES), { nombre: null, nuevo: false });
igual("nombre parecido pero distinto no se confunde", estandarizarProveedor("GL PALMA ASOCIADOS DEL NORTE S.A.S.", OFICIALES).nuevo, true);
const rProv = aplicarControles({ ...base, peso_bruto_kg: "2,070", tara_kg: "680", peso_neto_impreso_kg: "1,390", proveedor: "SAF - SOCIEDAD AGROVASPALMA S" }, { placaObligatoria: true, proveedoresOficiales: OFICIALES });
igual("al leer el tiquete se guarda el nombre oficial", rProv.ok && rProv.datos.proveedor, "SOCIEDAD AGROVASPALMA S.A.S.");
igual("los demás datos del tiquete no cambian", rProv.ok && [rProv.datos.numero, rProv.datos.neto_impreso_kg, rProv.datos.placa], ["402909", 1390, "TKL482"]);
// Nitidez con contraste normalizado (2026-12-11): letras grises nítidas no son «borrosas».
const patron = (claro: number, oscuro: number, borroso = false) => {
  const w = 200, h = 200, lum = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lum[y * w + x] = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? oscuro : claro;
  if (!borroso) return lum;
  const b = new Float32Array(w * h);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { let s = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += lum[(y + dy) * w + x + dx]; b[y * w + x] = s / 25; }
  return b;
};
const vNegro = varianzaLaplaciano(patron(240, 20), 200, 200), vGris = varianzaLaplaciano(patron(200, 110), 200, 200), vBorroso = varianzaLaplaciano(patron(240, 20, true), 200, 200);
igual("letras grises nítidas: nitidez parecida a letras negras (≥ 50 %)", vGris >= vNegro * 0.5, true);
igual("foto borrosa sigue midiendo mucho menos que la nítida", vBorroso < vNegro * 0.25, true);
// Lectura reforzada (2026-12-11, Lukeoil): solo con duda en un vital; el 100 % se mantiene.
const luke = { ...base, extractora: "Lukeoil", nit_extractora: null, numero_tiquete: "39994", fecha_entrada: "17-11-2026 06:58:06", peso_bruto_kg: "20.080", tara_kg: "8.690", peso_neto_impreso_kg: "11.390", placa: "AIG624", proveedor: "SOCIEDAD AGROVASPALMA SAS" };
igual("sin dudas vitales: no hace segunda lectura", necesitaReforzada({ ...luke, campos_dudosos: ["placa"] as LecturaCruda["campos_dudosos"] }), false);
igual("fecha dudosa: hace segunda lectura", necesitaReforzada({ ...luke, campos_dudosos: ["fecha_entrada"] as LecturaCruda["campos_dudosos"] }), true);
igual("neto sin leer: hace segunda lectura", necesitaReforzada({ ...luke, peso_neto_impreso_kg: null }), true);
igual("no es tiquete: no hace segunda lectura", necesitaReforzada({ ...luke, es_tiquete: false, peso_neto_impreso_kg: null }), false);
const dudaFecha = { ...luke, campos_dudosos: ["fecha_entrada"] as LecturaCruda["campos_dudosos"] };
const ref1 = combinarLecturas(dudaFecha, { ...luke, extractora: null, campos_dudosos: [] });
igual("reforzada segura: confirma los vitales", [ref1.cruda.campos_dudosos, ref1.nota], [[], "Lectura reforzada: datos vitales confirmados"]);
igual("se conserva la extractora de la primera lectura", ref1.cruda.extractora, "Lukeoil");
const ref2 = combinarLecturas(dudaFecha, { ...luke, campos_dudosos: ["fecha_entrada"] as LecturaCruda["campos_dudosos"] });
igual("reforzada también duda: sigue en revisión", [ref2.cruda.campos_dudosos, ref2.nota], [["fecha_entrada"], "Lectura reforzada: sigue dudoso fecha"]);
const ref3 = combinarLecturas(dudaFecha, { ...luke, numero_tiquete: "39984", campos_dudosos: [] });
igual("las dos seguras pero distinto N°: queda dudoso", ref3.cruda.campos_dudosos.includes("numero_tiquete"), true);
igual("la nota muestra los dos valores", /«39994» o «39984»/.test(ref3.cruda.observaciones ?? ""), true);
const ref4 = combinarLecturas(dudaFecha, { ...luke, es_tiquete: false });
igual("reforzada no reconoce el tiquete: se deja la primera", ref4.cruda, dudaFecha);
const rTiquete = aplicarControles(ref3.cruda, { placaObligatoria: true, ahora: new Date("2026-12-11T12:00:00-05:00") });
igual("con N° distinto el tiquete pasa a «Revisar» (no se rechaza)", rTiquete.ok && rTiquete.dudosos.includes("número"), true);
// Año cortado (2026-11-19, Oleoflores «19-noviembre-20 / 06:22:47»): solo con completarAnio.
const hoy19 = new Date("2026-11-19T12:00:00-05:00");
igual("Oleoflores: año cortado se completa", leerFechaTiquete("19-noviembre-20 / 06:22:47", { completarAnio: true, ahora: hoy19 })?.iso, "2026-11-19T06:22:47-05:00");
igual("Oleoflores: dice qué año se puso", leerFechaTiquete("19-noviembre-20 / 06:22:47", { completarAnio: true, ahora: hoy19 })?.anioCompletado, 2026);
igual("año cortado a 3 cifras (202)", leerFechaTiquete("19-noviembre-202", { completarAnio: true, ahora: hoy19 })?.iso, "2026-11-19T00:00:00-05:00");
igual("año cortado numérico 19/11/20", leerFechaTiquete("19/11/20 06:22", { completarAnio: true, ahora: hoy19 })?.iso, "2026-11-19T06:22:00-05:00");
igual("fin de año: 28-diciembre-20 subido el 2 de enero → año anterior", leerFechaTiquete("28-diciembre-20", { completarAnio: true, ahora: new Date("2027-01-02T09:00:00-05:00") })?.iso, "2026-12-28T00:00:00-05:00");
igual("año completo no se toca", leerFechaTiquete("19-noviembre-2026 06:22:47", { completarAnio: true, ahora: hoy19 })?.anioCompletado, null);
igual("sin la opción, mes en letras con año cortado sigue sin ser fecha", interpretarFechaTiquete("19-noviembre-20 / 06:22:47"), null);
igual("sin la opción, 19/11/20 sigue siendo 2020", interpretarFechaTiquete("19/11/20"), "2020-11-19T00:00:00-05:00");
igual("con la opción, sin día no hay fecha", leerFechaTiquete("noviembre-20", { completarAnio: true, ahora: hoy19 }), null);
const ole = { ...base, fecha_entrada: "19-noviembre-20 / 06:22:47", peso_bruto_kg: "20.480", tara_kg: "7.330", peso_neto_impreso_kg: "12.750", placa: "UPJ861" };
const rOle = aplicarControles(ole, { placaObligatoria: true, completarAnio: true, ahora: hoy19 });
igual("tiquete Oleoflores pasa con la nota del año", rOle.ok && rOle.notaFecha, "Año completado con 2026: el tiquete imprime solo «20»");
igual("tiquete Oleoflores: fecha 2026-11-19", rOle.ok && rOle.datos.fecha_entrada, "2026-11-19T06:22:47-05:00");
igual("tiquete Oleoflores sin la opción: se rechaza (fecha no válida)", aplicarControles(ole, { placaObligatoria: true, ahora: hoy19 }).ok, false);
const oleDudosa = aplicarControles({ ...ole, campos_dudosos: ["fecha_entrada"] as LecturaCruda["campos_dudosos"] }, { placaObligatoria: true, completarAnio: true, ahora: hoy19 });
igual("día o mes dudoso: sigue pasando a revisión", oleDudosa.ok && oleDudosa.dudosos.includes("fecha"), true);
const r1 = aplicarControles({ ...base, peso_bruto_kg: "2,070", tara_kg: "680", peso_neto_impreso_kg: "1,390" }, { placaObligatoria: true });
igual("Palnorte controles ok", r1.ok, true);
igual("Palnorte neto", r1.ok && r1.datos.peso_bruto_kg - r1.datos.tara_kg, 1390);
const r2 = aplicarControles({ ...base, peso_bruto_kg: "9.000", tara_kg: "26.500", peso_neto_impreso_kg: "17.500" }, { placaObligatoria: true });
igual("bruto/tara invertidos se ordenan", r2.ok && [r2.datos.peso_bruto_kg, r2.datos.tara_kg], [26500, 9000]);
const r3 = aplicarControles({ ...base, peso_bruto_kg: "6,320", tara_kg: "3,130", peso_neto_impreso_kg: "3,100" }, { placaObligatoria: true });
igual("resta no da el neto impreso: pasa con bruto y tara marcados", r3.ok && r3.dudosos, ["peso bruto", "tara"]);
igual("se cobra el neto impreso, no la resta", r3.ok && r3.datos.neto_impreso_kg, 3100);
const r10 = aplicarControles({ ...base, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", campos_dudosos: ["peso_neto_impreso_kg"] }, { placaObligatoria: true });
igual("neto impreso dudoso: pasa a revisión", r10.ok && r10.dudosos, ["peso neto"]);
const r4 = aplicarControles({ ...base, placa: null, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990" }, { placaObligatoria: true });
igual("placa no leída: pasa marcada", r4.ok && r4.dudosos, ["placa"]);
const r9 = aplicarControles({ ...base, numero_tiquete: null, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990" }, { placaObligatoria: true });
igual("sin número: se rechaza", r9.ok, false);
const pesos = { peso_bruto_kg: "16,280", tara_kg: "8,290", peso_neto_impreso_kg: "7,990" };
const p1 = aplicarControles({ ...base, ...pesos, proveedor: "GLEUM FOODS S.A.S.", campos_dudosos: ["proveedor"] }, { placaObligatoria: true });
igual("proveedor con letra dudosa: marcado", p1.ok && p1.dudosos, ["proveedor"]);
const p4 = aplicarControles({ ...base, ...pesos, proveedor: null }, { placaObligatoria: true });
igual("proveedor no leído: marcado", p4.ok && p4.dudosos, ["proveedor"]);
const p5 = aplicarControles({ ...base, ...pesos, conductor: "DEIVER M", bascula: "B1", campos_dudosos: ["conductor", "bascula"] }, { placaObligatoria: true });
igual("conductor y báscula dudosos: pasan marcados", p5.ok && p5.dudosos, ["conductor", "báscula"]);

const viejo = new Date(); viejo.setMonth(viejo.getMonth() - 7);
const r11 = aplicarControles({ ...base, fecha_entrada: `${viejo.getDate()}/${viejo.getMonth() + 1}/${viejo.getFullYear()}`, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990" }, { placaObligatoria: true });
igual("tiquete de hace 7 meses: fuera de periodo", !r11.ok && r11.fueraDePeriodo, true);
const reciente = new Date(); reciente.setMonth(reciente.getMonth() - 5);
const r12 = aplicarControles({ ...base, fecha_entrada: `${reciente.getDate()}/${reciente.getMonth() + 1}/${reciente.getFullYear()}`, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990" }, { placaObligatoria: true });
igual("tiquete de hace 5 meses: pasa", r12.ok, true);

const r5 = aplicarControles({ ...base, placa: "284DAF", peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990" }, { placaObligatoria: true });
igual("placa 284DAF aceptada sin dudas", r5.ok && r5.dudosos, []);
const r6d_sinNota = () => { const r = aplicarControles({ ...base, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", observaciones: "algo", campos_dudosos: ["placa"] }, { placaObligatoria: true }); return r.ok ? r.notaIA : "falló"; };
const r6 = aplicarControles({ ...base, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", observaciones: "número: 4.º dígito 5 o 6", campos_dudosos: ["numero_tiquete", "tara_kg"] }, { placaObligatoria: true });
igual("número dudoso: pasa a revisión", r6.ok && r6.dudosos, ["número", "tara"]);
igual("número dudoso: lleva la duda de la IA", r6.ok && r6.notaIA, "número: 4.º dígito 5 o 6");
igual("sin duda vital: sin nota de la IA", r6d_sinNota(), null);
const r6c = aplicarControles({ ...base, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", campos_dudosos: ["tara_kg", "fecha_entrada"] }, { placaObligatoria: true });
igual("fecha dudosa: pasa a revisión", r6c.ok && r6c.dudosos, ["fecha", "tara"]);
const r6d = aplicarControles({ ...base, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", campos_dudosos: ["tara_kg"] }, { placaObligatoria: true });
igual("tara dudosa sigue marcada aunque la resta cuadre", r6d.ok && r6d.dudosos, ["tara"]);
const viejoDudoso = new Date(); viejoDudoso.setMonth(viejoDudoso.getMonth() - 7);
const r6e = aplicarControles({ ...base, fecha_entrada: `${viejoDudoso.getDate()}/${viejoDudoso.getMonth() + 1}/${viejoDudoso.getFullYear()}`, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", campos_dudosos: ["fecha_entrada"] }, { placaObligatoria: true });
igual("fecha vieja pero dudosa: pasa a revisión, no fuera de periodo", r6e.ok && r6e.dudosos, ["fecha"]);
const r6b = aplicarControles({ ...base, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", campos_dudosos: ["placa"] }, { placaObligatoria: true });
igual("duda en placa: pasa marcada", r6b.ok && r6b.dudosos, ["placa"]);
const r8 = aplicarControles({ ...base, peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: null }, { placaObligatoria: true });
igual("sin neto impreso: no pasa", r8.ok, false);
const r8b = aplicarControles({ ...base, fecha_entrada: "99/99/2026", peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990", campos_dudosos: ["fecha_entrada"] }, { placaObligatoria: true });
igual("fecha ilegible: no pasa aunque venga dudosa", r8b.ok, false);
igual("parecidos: un dígito cambiado", sonParecidos("16754", "16764"), true);
igual("parecidos: un dígito de más", sonParecidos("16754", "167540"), true);
igual("parecidos: dos dígitos distintos no", sonParecidos("16754", "16768"), false);
igual("parecidos: el mismo no", sonParecidos("16754", "16754"), false);
const r7 = aplicarControles({ ...base, placa: "X1", peso_bruto_kg: "11630", tara_kg: "6640", peso_neto_impreso_kg: "4990" }, { placaObligatoria: true });
igual("placa rara: pasa marcada", r7.ok && r7.dudosos, ["placa"]);

// Cruce de pesos (2026-12-12, Palmali 3163: tara 590 y neto 550 leídos al revés). La resta cuadra igual.
const p3163 = { ...base, extractora: "Palmali", numero_tiquete: "3163", fecha_entrada: "2026-12-05 10:30:14 AM", placa: "690ADW", proveedor: null, peso_bruto_kg: "1140", rotulo_peso_bruto: "Peso Entrada" };
const bien = aplicarControles({ ...p3163, tara_kg: "590", rotulo_tara: "Peso Salida", peso_neto_impreso_kg: "550", rotulo_peso_neto: "Peso Neto" }, { placaObligatoria: true, ahora: new Date("2026-12-11T12:00:00Z") });
igual("tara mayor que el neto, bien rotulada: no hay aviso de cruce", bien.ok && [bien.datos.tara_kg, bien.datos.neto_impreso_kg, bien.dudosos.includes("peso neto")], [590, 550, false]);
const cruzado = aplicarControles({ ...p3163, tara_kg: "550", rotulo_tara: "Peso Neto", peso_neto_impreso_kg: "590", rotulo_peso_neto: "Peso Salida" }, { placaObligatoria: true, ahora: new Date("2026-12-11T12:00:00Z") });
igual("pesos cruzados: el neto queda como dato vital dudoso (Revisar)", cruzado.ok && cruzado.dudosos.includes("peso neto"), true);
igual("pesos cruzados: la nota explica el cruce", cruzado.ok && /Posible cruce de pesos/.test(cruzado.notaIA ?? ""), true);
const sinRotulo = aplicarControles({ ...p3163, tara_kg: "590", rotulo_tara: "Peso Salida", peso_neto_impreso_kg: "550", rotulo_peso_neto: null }, { placaObligatoria: true, ahora: new Date("2026-12-11T12:00:00Z") });
igual("sin rótulo del neto: también a Revisar", sinRotulo.ok && sinRotulo.dudosos.includes("peso neto"), true);
igual("tara junto al rótulo del neto: cruce", revisarRotulos({ peso_bruto_kg: "1140", tara_kg: "550", peso_neto_impreso_kg: "590", rotulo_peso_bruto: "Peso Entrada", rotulo_tara: "Peso Neto", rotulo_peso_neto: "Peso Neto" }).cruce, true);
for (const [ext, b, t, n] of [
  ["Palmali / Agrovaspalma", "Peso Entrada :", "Peso Salida :", "Peso Neto :"],
  ["Oleoflores", "PESO BRUTO", "TARA:", "TOTAL KILOS:"],
  ["Lukeoil", "PESO BRUTO:", "TARA:", "PESO NETO:"],
  ["Palnorte", "PESO - fila ENTRADA", "PESO - fila SALIDA", "PESO NETO (fila SALIDA)"],
  ["Babú Palm", "PESOS (Kg) primera fila", "PESOS (Kg) segunda fila", "PESO NETO (Kg)"],
]) igual(`rótulos reales de ${ext}: sin falsa alarma`, revisarRotulos({ peso_bruto_kg: "1", tara_kg: "1", peso_neto_impreso_kg: "1", rotulo_peso_bruto: b, rotulo_tara: t, rotulo_peso_neto: n }), { cruce: false, brutoDudoso: false, nota: null });
igual("Lukeoil con cruce: hace segunda lectura", necesitaReforzada({ ...luke, rotulo_peso_neto: "TARA:" }), true);
igual("Lukeoil con rótulos bien: no hace segunda lectura", necesitaReforzada({ ...luke, rotulo_peso_bruto: "PESO BRUTO:", rotulo_tara: "TARA:", rotulo_peso_neto: "PESO NETO:" }), false);
// Terminación mal impresa (2026-12-12, Lukeoil 41331 y 41398: imprime mal la S, «SAS» sale «GAP»).
igual("«SOCIEDAD AGROVASPALMA GAP» → oficial, avisando la terminación", estandarizarProveedor("SOCIEDAD AGROVASPALMA GAP", OFICIALES), { nombre: "SOCIEDAD AGROVASPALMA S.A.S.", nuevo: false, terminacion: "GAP" });
igual("«PALMALI ASOCIADOS SA5» → oficial", estandarizarProveedor("PALMALI ASOCIADOS SA5", OFICIALES).nombre, "PALMALI ASOCIADOS S.A.S.");
igual("«SOCIEDAD AGROVASPALMA S.A.S» sigue sin aviso", estandarizarProveedor("SOCIEDAD AGROVASPALMA S.A.S", OFICIALES), { nombre: "SOCIEDAD AGROVASPALMA S.A.S.", nuevo: false });
igual("terminación de 4 letras: no se acepta", estandarizarProveedor("SOCIEDAD AGROVASPALMA GAPS", OFICIALES).nuevo, true);
igual("dos palabras después del núcleo: no se acepta", estandarizarProveedor("GL PALMA ASOCIADOS DEL NORTE", OFICIALES).nuevo, true);
igual("núcleo distinto con palabra corta: no se acepta", estandarizarProveedor("SOCIEDAD AGROVASFALMA GAP", OFICIALES).nuevo, true);
igual("sin núcleo antes (una sola palabra): no se acepta", estandarizarProveedor("GAP", OFICIALES).nuevo, true);
const rGap = aplicarControles({ ...base, peso_bruto_kg: "18210", tara_kg: "8850", peso_neto_impreso_kg: "9360", proveedor: "SOCIEDAD AGROVASPALMA GAP" }, { placaObligatoria: true, proveedoresOficiales: OFICIALES });
igual("al leer: guarda el oficial y queda proveedor a Revisar con nota", rGap.ok && [rGap.datos.proveedor, rGap.dudosos.includes("proveedor"), rGap.notaProveedor], ["SOCIEDAD AGROVASPALMA S.A.S.", true, "Proveedor: terminación «GAP» leída como S.A.S. (se leyó «SOCIEDAD AGROVASPALMA GAP»)"]);
igual("proveedor bien leído: sin nota ni Revisar", rProv.ok && [rProv.dudosos.includes("proveedor"), rProv.notaProveedor], [false, null]);
// Nombre cortado (2026-12-12, Oleoflores: «SAF - INVERSIONES AGROPALNOR», 19 tiquetes).
igual("«SAF - INVERSIONES AGROPALNOR» → oficial, sin aviso", estandarizarProveedor("SAF - INVERSIONES AGROPALNOR", OFICIALES), { nombre: "INVERSIONES AGROPALNORT S.A.S.", nuevo: false });
igual("«INVERSIONES AGROPAL» (faltan 4 letras): no se acepta", estandarizarProveedor("INVERSIONES AGROPAL", OFICIALES).nuevo, true);
igual("«GL PALMA» solo: no se acepta (falta mucho)", estandarizarProveedor("GL PALMA", OFICIALES).nuevo, true);
igual("corte que encaja con dos oficiales: no se acepta", estandarizarProveedor("ALFA PALM", ["ALFA PALMA S.A.S.", "ALFA PALMS S.A.S."]).nuevo, true);
const rCorte = aplicarControles({ ...base, peso_bruto_kg: "2,070", tara_kg: "680", peso_neto_impreso_kg: "1,390", proveedor: "SAF - INVERSIONES AGROPALNOR" }, { placaObligatoria: true, proveedoresOficiales: OFICIALES });
igual("al leer el nombre cortado: oficial y sin Revisar", rCorte.ok && [rCorte.datos.proveedor, rCorte.dudosos.includes("proveedor"), rCorte.notaProveedor], ["INVERSIONES AGROPALNORT S.A.S.", false, null]);
// Doble pesaje (2026-12-16, Oleoflores N° 1000076454: Peso neto 6.960, Total kilos 2.960 → se cobra 2.960).
const oleDP = { ...base, extractora: "Oleoflores", numero_tiquete: "1000076454", fecha_entrada: "07-diciembre-2026", placa: "CA54AY7V", proveedor: "SAF - SOCIEDAD AGROVASPALMA S", peso_bruto_kg: "11.450", tara_kg: "4.490", rotulo_peso_bruto: "PESO BRUTO", rotulo_tara: "TARA:", rotulo_peso_neto: "PESO NETO:" };
const opOle = { placaObligatoria: false, doblePesaje: true, ahora: new Date("2026-12-16T12:00:00Z") };
const dp = aplicarControles({ ...oleDP, peso_neto_impreso_kg: "6.960", total_kilos_kg: "2.960" }, opOle);
igual("doble pesaje: se cobra Total kilos", dp.ok && dp.datos.neto_impreso_kg, 2960);
igual("doble pesaje: bruto y tara como están impresos", dp.ok && [dp.datos.peso_bruto_kg, dp.datos.tara_kg], [11450, 4490]);
igual("doble pesaje: va a Revisar (peso neto vital dudoso)", dp.ok && dp.dudosos.includes("peso neto"), true);
igual("doble pesaje: aviso para la administradora", dp.ok && /Doble pesaje: Peso neto 6\.960 kg y Total kilos 2\.960 kg/.test(dp.notaDoblePesaje ?? ""), true);
igual("doble pesaje: la resta (6.960) cuadra con el Peso neto impreso, sin aviso de bruto/tara", dp.ok && [dp.dudosos.includes("peso bruto"), dp.dudosos.includes("tara")], [false, false]);
const igualesOle = aplicarControles({ ...oleDP, peso_neto_impreso_kg: "6.960", total_kilos_kg: "6.960" }, opOle);
igual("Oleoflores con Peso neto = Total kilos: normal, sin Revisar", igualesOle.ok && [igualesOle.datos.neto_impreso_kg, igualesOle.dudosos.includes("peso neto"), igualesOle.notaDoblePesaje], [6960, false, null]);
const otraExt = aplicarControles({ ...oleDP, peso_neto_impreso_kg: "6.960", total_kilos_kg: "2.960" }, { ...opOle, doblePesaje: false });
igual("extractora sin doble pesaje configurado: no cambia el neto", otraExt.ok && [otraExt.datos.neto_impreso_kg, otraExt.notaDoblePesaje], [6960, null]);
const dudaTotal = aplicarControles({ ...oleDP, peso_neto_impreso_kg: "6.960", total_kilos_kg: "6.960", campos_dudosos: ["total_kilos_kg"] as LecturaCruda["campos_dudosos"] }, opOle);
igual("Total kilos dudoso en Oleoflores: a Revisar", dudaTotal.ok && dudaTotal.dudosos.includes("peso neto"), true);
// La API de Claude rechaza el esquema si tiene más de 16 campos que admiten null (2026-12-16: con 17
// falló toda lectura). Contar aquí evita volver a desplegar un esquema que la API no acepta.
const opcionales = Object.values(LecturaCruda.shape).filter((c) => c.safeParse(null).success).length;
igual("esquema de lectura: como máximo 16 campos opcionales (límite de la API)", opcionales <= 16, true);
igual("extracto: detalle de tiquete con formato", formatoDetalleExtracto("Palmali N° 3379 — 0.75000000000000000000 t × $595000.00").replace(/\s/g, " "), "Palmali N° 3379 — 0,750 t × $ 595.000");
igual("extracto: detalle sin esa forma queda igual", formatoDetalleExtracto("Saldo a favor del comprador"), "Saldo a favor del comprador");
console.log(fallos ? `\n${fallos} prueba(s) fallaron` : "\nTodas las pruebas pasaron");
process.exit(fallos ? 1 : 0);
