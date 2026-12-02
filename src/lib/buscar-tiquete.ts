import "server-only";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** El N° como lo guarda la lectura: mayúsculas, solo letras, números y guiones. */
export const normalizarNumero = (t: string) => t.toUpperCase().replace(/[^A-Z0-9-]/g, "");

/**
 * Buscar un tiquete por su N° EXACTO desde «Mis tiquetes» (decisión del usuario 2026-12-02).
 *  - `propios`: los tiquetes del comprador con ese número (aprobados, anulados, pendientes o
 *    rechazados), leídos con su sesión: la base (RLS) solo le entrega los suyos.
 *  - `deOtro`: si ese número existe en un tiquete de OTRO comprador (aprobado vigente o pendiente).
 *    Se averigua con permiso interno y SOLO se cuenta: al comprador le llega sí o no, ningún dato.
 */
export async function buscarTiqueteComprador(compradorId: string, texto: string) {
  const numero = normalizarNumero(texto);
  if (!numero) return { numero, propios: [], deOtro: false };
  const supabase = await supabaseServidor();
  const admin = supabaseAdmin();
  const [aprobados, pendientes, otroAprobado, otroPendiente] = await Promise.all([
    supabase.from("tiquetes").select("*, extractoras(nombre)").eq("numero", numero).eq("comprador_id", compradorId).order("fecha_entrada", { ascending: false }),
    supabase.from("tiquetes_pendientes").select("*, extractoras(nombre)").eq("numero", numero).eq("comprador_id", compradorId).order("cargado_en", { ascending: false }),
    admin.from("tiquetes").select("id", { count: "exact", head: true }).eq("numero", numero).eq("estado", "vigente").neq("comprador_id", compradorId),
    admin.from("tiquetes_pendientes").select("id", { count: "exact", head: true }).eq("numero", numero).eq("estado", "pendiente").neq("comprador_id", compradorId),
  ]);
  return {
    numero,
    propios: [...(aprobados.data ?? []), ...(pendientes.data ?? [])],
    deOtro: (otroAprobado.count ?? 0) + (otroPendiente.count ?? 0) > 0,
  };
}
