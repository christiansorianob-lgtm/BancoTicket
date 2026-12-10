import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { esGestor, perfilActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { montoDesdeTexto } from "@/lib/numeros";
import { borrarSoporte, guardarSoporteAbono } from "@/lib/facturas/soporte";
import { FORMAS_PAGO } from "@/lib/facturas/tipos";

/**
 * Registrar un abono de un CLIENTE a un EMISOR (decisión del usuario 2026-11-10: cada cliente con cada
 * emisor es una cuenta independiente; el abono no va a una factura en particular). Es una ruta y no una acción de servidor porque el soporte (foto o PDF)
 * puede pesar hasta 4 MB. Las fotos se enderezan y se reducen a 2000 px.
 */
export async function POST(request: Request) {
  const perfil = await perfilActual();
  if (!perfil || !esGestor(perfil.rol)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const form = await request.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();

  const monto = montoDesdeTexto(texto("monto"));
  if (!monto || monto <= 0) return NextResponse.json({ error: "Escriba el monto abonado" }, { status: 400 });
  const forma = texto("forma_pago");
  if (!(FORMAS_PAGO as readonly string[]).includes(forma)) return NextResponse.json({ error: "Elija la forma de pago" }, { status: 400 });
  const fecha = texto("fecha");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return NextResponse.json({ error: "Fecha del abono no válida" }, { status: 400 });
  if (!texto("emisor_nit")) return NextResponse.json({ error: "Elija el emisor" }, { status: 400 });
  if (!texto("realizado_por")) return NextResponse.json({ error: "Escriba quién realiza el abono" }, { status: 400 });

  // Soporte opcional: se sube primero; si el abono no se registra, se borra.
  let soporte_path: string | null = null;
  const archivo = form.get("soporte");
  if (archivo instanceof File && archivo.size > 0) {
    const guardado = await guardarSoporteAbono(archivo);
    if ("error" in guardado) return NextResponse.json({ error: guardado.error }, { status: 400 });
    soporte_path = guardado.ruta;
  }

  const supabase = await supabaseServidor();
  const { data: id, error } = await supabase.rpc("fact_registrar_abono", { p: {
    cliente_id: texto("cliente_id"), emisor_nit: texto("emisor_nit"), fecha, monto, forma_pago: forma, referencia: texto("referencia"),
    realizado_por: texto("realizado_por"), observacion: texto("observacion"), soporte_path,
  } });
  if (error) {
    if (soporte_path) await borrarSoporte(soporte_path);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  revalidatePath("/facturas", "layout");
  return NextResponse.json({ id });
}
