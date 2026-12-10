import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { esGestor, perfilActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { borrarSoporte, guardarSoporteAbono } from "@/lib/facturas/soporte";

/**
 * Adjuntar el soporte a un abono YA registrado (decisión del usuario 2026-12-10): solo si no tiene y
 * solo abonos vigentes (lo garantiza `fact_poner_soporte_abono`); una vez puesto no se cambia. Es una
 * ruta y no una acción de servidor porque el archivo puede pesar hasta 4 MB.
 */
export async function POST(request: Request) {
  const perfil = await perfilActual();
  if (!perfil || !esGestor(perfil.rol)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Abono no válido" }, { status: 400 });
  const archivo = form.get("soporte");
  if (!(archivo instanceof File) || archivo.size === 0) return NextResponse.json({ error: "Elija la foto o el PDF del soporte" }, { status: 400 });

  const guardado = await guardarSoporteAbono(archivo);
  if ("error" in guardado) return NextResponse.json({ error: guardado.error }, { status: 400 });
  const { error } = await (await supabaseServidor()).rpc("fact_poner_soporte_abono", { p_id: id, p_ruta: guardado.ruta });
  if (error) {
    await borrarSoporte(guardado.ruta); // que no quede un archivo suelto
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  revalidatePath("/facturas", "layout");
  return NextResponse.json({ ok: true });
}
