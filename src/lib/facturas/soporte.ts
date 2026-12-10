import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { MAX_BYTES_FACTURA, tipoReal } from "./validar";

/**
 * Guarda el soporte de un abono (foto o PDF, máx. 4 MB) en el bucket `facturas`, en `abonos/<año>/`.
 * Las fotos se enderezan y se reducen a 2000 px. Devuelve la ruta o un error para mostrar.
 */
export async function guardarSoporteAbono(archivo: File): Promise<{ ruta: string } | { error: string }> {
  if (archivo.size > MAX_BYTES_FACTURA) return { error: "El soporte pesa más de 4 MB" };
  let bytes: Buffer = Buffer.from(await archivo.arrayBuffer());
  const tipo = tipoReal(bytes);
  if (!tipo) return { error: "El soporte debe ser foto (JPG, PNG, WebP) o PDF" };
  if (tipo !== "pdf") bytes = await sharp(bytes).rotate().resize(2000, 2000, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  const ruta = `abonos/${new Date().getFullYear()}/${randomUUID()}.${tipo === "pdf" ? "pdf" : "jpg"}`;
  const { error } = await supabaseAdmin().storage.from("facturas").upload(ruta, bytes, { contentType: tipo === "pdf" ? "application/pdf" : "image/jpeg" });
  return error ? { error: "No se pudo guardar el soporte" } : { ruta };
}

/** Borra un soporte recién subido cuando el registro no se pudo guardar. */
export const borrarSoporte = (ruta: string) => supabaseAdmin().storage.from("facturas").remove([ruta]);
