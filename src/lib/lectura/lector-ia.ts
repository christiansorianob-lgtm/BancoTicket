import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { LecturaCruda, type ExtractoraParaLeer, type LectorTiquete } from "./tipos";
import { registrarConsumo } from "./consumo";

const MODELO = "claude-haiku-5-5";

const INSTRUCCIONES = `Lees fotos de tiquetes de báscula de extractoras de fruta de palma de aceite en Colombia.
Devuelve los campos exactamente como están impresos (no conviertas unidades ni corrijas números).

Sinónimos de los campos:
- Número de tiquete: "Entrada de materia prima No.", "Entrada de producto No.", "N° Tiquete", "Tiquete N°". No confundir con la cédula, la guía de transporte ni el NIT, salvo que la plantilla de la extractora indique otra cosa.
- Peso bruto (camión con fruta, el mayor): "Peso entrada", "Peso bruto", primera fila de "Pesos (Kg)" o "Peso".
- Tara (camión vacío; menor que el bruto, pero PUEDE SER MAYOR QUE EL NETO, es normal en motos y vehículos pequeños): "Peso salida", "Tara", segunda fila de "Pesos (Kg)" o "Peso".
- Peso neto: "Peso neto", "Total kilos" (solo si no hay un rótulo "Peso neto").
- Total kilos: si el tiquete tiene el rótulo "TOTAL KILOS", copia su valor en "total_kilos_kg" aunque sea igual al peso neto. Si tiene los dos rótulos, "peso_neto_impreso_kg" es el valor junto a "Peso neto" y "total_kilos_kg" el de "Total kilos": no los iguales ni los corrijas (pueden ser distintos por doble pesaje). Total kilos es crítico como el peso neto.
Pesos: nunca los ordenes ni los asignes por tamaño. Cada número va con el rótulo que está en su MISMA fila, aunque la foto venga girada o el valor quede lejos del rótulo. En "rotulo_peso_bruto", "rotulo_tara" y "rotulo_peso_neto" copia el rótulo impreso junto al que leíste cada número.
- Placa: "Placa vehículo", "Placa", "Vehículo".
- Conductor: "Conductor" (puede venir vacío).
- Proveedor: "Proveedor" (empresa o persona que vende la fruta, ej. "INVERSIONES AGROPALNORT S.A.S."). No confundir con la extractora ni con el conductor.
- Fecha: "Fecha de entrada", "Fecha entrada", "Fecha y hora: Entrada", "Fecha". Incluye la hora si aparece.
- Báscula: solo si está impresa.

La foto puede venir girada, con firmas o sellos encima, reflejos u otros papeles debajo: lee solo el tiquete.
Campo que no se ve: null. Críticos: número de tiquete, peso neto impreso y fecha (día, mes, año): exige certeza total de cada dígito; si uno está borroso, tapado, doblado o podría ser otro (3/9, 5/6, 6/8/9, 1/7, 0/8, 3/8, 4/9), márcalo en "campos_dudosos" aunque creas saber cuál es, y di en "observaciones" qué dígito y qué opciones (ej. "número: 4.º dígito 5 o 6"). Demás campos: márcalos si un carácter podría ser otro; en nombres, una letra confundible (O/G/C/Q, M/N, U/V) es duda. Lee cada peso tal cual: que bruto − tara no dé el neto nunca hace dudoso un campo. No inventes.
Si la imagen no es un tiquete de báscula, es_tiquete = false.

Extractora: primero identifica qué empresa emitió el tiquete (la que pesa la fruta, no el proveedor): copia su NIT en "nit_extractora" y su nombre en "extractora_impresa". Compáralos con las extractoras registradas (NIT, nombres impresos, logo) y devuelve en "extractora" el nombre EXACTO de la lista; el nombre de la lista puede ser distinto al impreso (ej. una extractora registrada como "NodoLa4" imprime "Sociedad Agrovaspalma S.A.S."). Luego lee los campos siguiendo el formato de esa extractora que más se parezca al tiquete (puede tener varios). Si no es ninguna de la lista, "extractora" = null y lee con las reglas generales.`;

export class LectorIA implements LectorTiquete {
  private cliente = new Anthropic();

  async leer(imagen: { base64: string; tipo: "image/webp" | "image/jpeg" }, extractoras: ExtractoraParaLeer[], usuarioId?: string) {
    const lista = JSON.stringify(extractoras);

    const respuesta = await this.cliente.messages.parse({
      model: MODELO,
      max_tokens: 4000,
      output_config: { effort: "medium", format: zodOutputFormat(LecturaCruda) },
      system: INSTRUCCIONES,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: imagen.tipo, data: imagen.base64 } },
            { type: "text", text: `Extractoras registradas:\n${lista}\n\nIdentifica la extractora y extrae los campos del tiquete.` },
          ],
        },
      ],
    });
    // Solo guarda los tokens que la IA ya informó: no hace llamadas adicionales.
    await registrarConsumo("lectura", MODELO, respuesta.usage, usuarioId);

    if (respuesta.stop_reason === "refusal") throw new Error("El lector rechazó la imagen");
    if (respuesta.stop_reason === "max_tokens" || !respuesta.parsed_output) throw new Error("Lectura incompleta");
    return respuesta.parsed_output;
  }
}

/** Indicaciones extra de la lectura reforzada (papel térmico desteñido, ej. Lukeoil). */
const REFORZADA = `
LECTURA REFORZADA: una primera lectura de esta foto dudó de un dato crítico. El papel puede ser térmico, desteñido, arrugado o con sombras: revisa con especial cuidado el número de tiquete, el peso neto impreso y la fecha de entrada, dígito por dígito. Mantén la regla: si un dígito no es 100 % seguro, márcalo en "campos_dudosos" y explica en "observaciones" qué dígito y qué opciones. No adivines ni completes con la resta bruto − tara.`;

/**
 * Segunda lectura con un modelo más fuerte (decisión del usuario 2026-12-11): misma foto ORIGINAL,
 * solo la extractora ya identificada. Si el modelo rechaza o no termina, lanza error y la ruta se queda
 * con la primera lectura. Queda en consumo_ia como 'lectura_reforzada'.
 */
export async function leerReforzada(imagen: { base64: string; tipo: "image/webp" | "image/jpeg" }, extractora: ExtractoraParaLeer, modelo: string, usuarioId?: string) {
  const respuesta = await new Anthropic().messages.parse({
    model: modelo,
    max_tokens: 16000,
    output_config: { effort: "high", format: zodOutputFormat(LecturaCruda) },
    system: INSTRUCCIONES + REFORZADA,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: imagen.tipo, data: imagen.base64 } },
        { type: "text", text: `Extractoras registradas:\n${JSON.stringify([extractora])}\n\nExtrae los campos del tiquete.` },
      ],
    }],
  });
  await registrarConsumo("lectura_reforzada", modelo, respuesta.usage, usuarioId);
  if (respuesta.stop_reason === "refusal") throw new Error("La lectura reforzada rechazó la imagen");
  if (respuesta.stop_reason === "max_tokens" || !respuesta.parsed_output) throw new Error("Lectura reforzada incompleta");
  return respuesta.parsed_output;
}

export function lectorConfigurado(): LectorTiquete {
  // Fase 2: LECTOR_TIQUETES=ocr usará Tesseract.js con plantillas por extractora.
  return new LectorIA();
}
