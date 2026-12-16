import { z } from "zod";

/** Campos estándar tal como los devuelve el lector (texto crudo del tiquete). */
export const LecturaCruda = z.object({
  es_tiquete: z.boolean().describe("true si la imagen es un tiquete de báscula legible"),
  numero_tiquete: z.string().nullable().describe("Número del tiquete, solo dígitos/letras, sin rótulo"),
  fecha_entrada: z.string().nullable().describe("Fecha y hora de entrada tal como aparece impresa"),
  peso_bruto_kg: z.string().nullable().describe("Peso bruto/entrada tal como aparece impreso, en kilos"),
  tara_kg: z.string().nullable().describe("Tara/peso salida tal como aparece impreso, en kilos"),
  peso_neto_impreso_kg: z.string().nullable().describe("Peso neto impreso, si existe"),
  rotulo_peso_bruto: z.string().nullable().describe("Rótulo impreso junto al que está el peso bruto (ej. \"Peso Entrada\"); si no tiene rótulo propio, columna y fila (ej. \"PESOS (Kg) - fila ENTRADA\")"),
  rotulo_tara: z.string().nullable().describe("Rótulo impreso junto al que está la tara (ej. \"Peso Salida\", \"TARA\"); si no tiene rótulo propio, columna y fila"),
  total_kilos_kg: z.string().nullable().describe("Valor del rótulo \"TOTAL KILOS\" tal como aparece impreso, aunque sea igual al peso neto; null si el tiquete no tiene ese rótulo"),
  rotulo_peso_neto: z.string().nullable().describe("Rótulo impreso junto al que está el peso neto (ej. \"Peso Neto\", \"Total kilos\")"),
  placa: z.string().nullable(),
  conductor: z.string().nullable(),
  proveedor: z.string().nullable().describe("Proveedor impreso (quien vende la fruta), tal como aparece"),
  bascula: z.string().nullable(),
  // Sin .nullable(): la API admite como máximo 16 campos opcionales (null) en el esquema.
  observaciones: z.string().describe("Problemas de lectura: borroso, tapado por sello, girado, etc.; vacío (\"\") si no hay"),
  extractora_impresa: z.string().nullable().describe("Nombre de la extractora (empresa que pesa) según el logo o el encabezado del tiquete"),
  nit_extractora: z.string().nullable().describe("NIT de la extractora tal como está impreso (no el del proveedor); null si no aparece"),
  extractora: z.string().nullable().describe("Nombre EXACTO, tal como aparece en la lista de extractoras registradas, de la extractora que emitió el tiquete; null si no es ninguna de la lista"),
  campos_dudosos: z
    .array(z.enum(["numero_tiquete", "fecha_entrada", "peso_bruto_kg", "tara_kg", "peso_neto_impreso_kg", "total_kilos_kg", "placa", "proveedor", "conductor", "bascula"]))
    .describe("Campos que no se leyeron con total certeza (cualquier carácter dudoso). Vacío solo si todo es 100 % seguro."),
});
export type LecturaCruda = z.infer<typeof LecturaCruda>;

/** Datos normalizados que se muestran al comprador y se guardan. */
export type DatosTiquete = {
  numero: string;
  fecha_entrada: string; // ISO con zona de Colombia
  peso_bruto_kg: number;
  tara_kg: number;
  neto_impreso_kg: number | null;
  placa: string | null;
  conductor: string | null;
  proveedor: string | null;
  bascula: string | null;
};

/** dudoso: el dato pasó pero el administrador debe verificarlo. */
export type Control = { nombre: string; ok: boolean; mensaje: string; dudoso?: boolean };

export type ResultadoLectura =
  | { ok: true; datos: DatosTiquete; controles: Control[]; cruda: LecturaCruda; dudosos: string[]; notaIA: string | null; notaFecha?: string | null; notaProveedor?: string | null; notaDoblePesaje?: string | null }
  | { ok: false; motivo: string; controles: Control[]; cruda: LecturaCruda | null; fueraDePeriodo?: boolean };

/** Extractora con todo lo que se aprendió de ella, para que la IA la reconozca y la lea. */
export type ExtractoraParaLeer = { nombre: string; nit: string | null; nombres_impresos: string[]; formatos: unknown[] };

/** Proveedor de lectura intercambiable (IA por API u OCR gratuito). */
export interface LectorTiquete {
  /** La IA identifica la extractora entre las registradas y lee con el formato que corresponda. */
  leer(imagen: { base64: string; tipo: "image/webp" | "image/jpeg" }, extractoras: ExtractoraParaLeer[], usuarioId?: string): Promise<LecturaCruda>;
}
