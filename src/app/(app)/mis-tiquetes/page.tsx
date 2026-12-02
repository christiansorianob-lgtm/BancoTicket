import Link from "next/link";
import { exigirComprador } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { leerConfiguracion } from "@/lib/config";
import { urlsFotos } from "@/lib/fotos";
import { fechaHora } from "@/lib/fechas";
import { netoKg } from "@/lib/numeros";
import { ValorTiquete } from "@/components/valor-tiquete";
import { Dato, EstadoChip, Vacio } from "@/components/ui";
import { BotonEliminarRechazado } from "./eliminar";
import { Paginacion } from "@/components/paginacion";
import { leerParametros, paginaDesde } from "@/lib/paginacion";
import { buscarTiqueteComprador } from "@/lib/buscar-tiquete";
import { Search } from "lucide-react";
import type { Configuracion } from "@/lib/config";

const FILTROS = [
  { valor: "pendiente", texto: "Pendientes" },
  { valor: "vigente", texto: "Aprobados" },
  { valor: "rechazado", texto: "Rechazados" },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fila = any;

/** Tarjeta de un tiquete del comprador. `soloLectura`: sin «Eliminar» (resultado de la búsqueda). */
function TarjetaTiquete({ t, foto, config, soloLectura = false }: { t: Fila; foto?: string; config: Configuracion; soloLectura?: boolean }) {
  const neto = netoKg(t);
  const aprobado = t.estado === "vigente";
  const conPrecio = t.precio_tonelada != null;
  return (
    <li className="tarjeta">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-profundo">{t.extractoras?.nombre} · N° {t.numero}</p>
          <p className="text-sm text-suave">{fechaHora(t.fecha_entrada)}</p>
        </div>
        <EstadoChip estado={t.estado} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <Dato etiqueta="Placa">{t.placa ?? "—"}</Dato>
        {t.proveedor && <Dato etiqueta="Proveedor">{t.proveedor}</Dato>}
      </dl>
      <ValorTiquete toneladas={neto / 1000} precio={t.precio_tonelada} valor={t.valor} conPrecio={aprobado}
        verPeso={!aprobado || conPrecio || config.comprador_ve_toneladas_sin_precio} />
      {t.estado === "rechazado" && (
        <p className="mt-3 rounded-lg bg-error-suave p-2 text-sm text-error"><b>Motivo:</b> {t.motivo_rechazo}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {foto && <a href={foto} target="_blank" rel="noopener noreferrer" className="boton-secundario text-sm">Ver foto</a>}
        {t.estado === "rechazado" && !soloLectura && <BotonEliminarRechazado id={t.id} />}
      </div>
    </li>
  );
}

export default async function MisTiquetes({ searchParams }: PageProps<"/mis-tiquetes">) {
  const perfil = await exigirComprador();
  const sp = await searchParams;
  // Búsqueda por N° EXACTO (decisión del usuario 2026-12-02): solo sus tiquetes; de otro, solo «existe».
  const buscar = typeof sp.buscar === "string" ? sp.buscar.trim().slice(0, 40) : "";
  const e = sp.estado;
  const estado = FILTROS.some((f) => f.valor === e) ? (e as string) : "pendiente";
  const pagina = paginaDesde(leerParametros(sp));
  const supabase = await supabaseServidor();
  const config = await leerConfiguracion();

  // De a 10 por página (con sus fotos): la lista del comprador crece con cada tiquete.
  const { data, count } =
    estado === "vigente"
      ? await supabase.from("tiquetes").select("*, extractoras(nombre)", { count: "exact" }).eq("estado", "vigente").order("fecha_entrada", { ascending: false }).order("id").range(pagina.desde, pagina.hasta)
      : await supabase.from("tiquetes_pendientes").select("*, extractoras(nombre)", { count: "exact" }).eq("estado", estado).order("cargado_en", { ascending: false }).order("id").range(pagina.desde, pagina.hasta);
  const filas = data ?? [];
  const fotos = await urlsFotos(filas.map((f) => f.imagen_ruta));
  const busqueda = buscar ? await buscarTiqueteComprador(perfil.id, buscar) : null;
  const fotosBusqueda = busqueda ? await urlsFotos(busqueda.propios.map((f) => f.imagen_ruta)) : {};

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="titulo">Mis tiquetes</h1>
      <form method="get" className="tarjeta flex items-end gap-2">
        <label className="min-w-0 flex-1"><span className="etiqueta">Buscar por N° de tiquete</span>
          <input name="buscar" defaultValue={buscar} className="campo" placeholder="Número completo, ej.: 39557" inputMode="text" autoComplete="off" />
        </label>
        <button className="boton-primario"><Search className="size-5" aria-hidden /> Buscar</button>
      </form>

      {busqueda && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-profundo">Resultado para el N° {busqueda.numero || buscar}</h2>
            <Link href={`/mis-tiquetes?estado=${estado}`} className="text-sm font-semibold text-primario underline">Quitar búsqueda</Link>
          </div>
          {busqueda.propios.length > 0 && (
            <ul className="space-y-3">
              {busqueda.propios.map((t) => <TarjetaTiquete key={t.id} t={t} foto={t.imagen_ruta ? fotosBusqueda[t.imagen_ruta] : undefined} config={config} soloLectura />)}
            </ul>
          )}
          {busqueda.deOtro && (
            <div className="rounded-xl border-2 border-alerta bg-alerta-suave p-3 text-sm font-semibold text-alerta" role="status">
              {busqueda.propios.length > 0 ? "Además, este número también existe en un tiquete que no está registrado a su nombre." : "Este tiquete existe pero no está registrado a su nombre."}{" "}
              Si tiene dudas, consúltelo con la administradora.
            </div>
          )}
          {busqueda.propios.length === 0 && !busqueda.deOtro && <Vacio>No hay ningún tiquete registrado con ese número.</Vacio>}
        </section>
      )}
      <div className="flex gap-2 overflow-x-auto">
        {FILTROS.map((f) => (
          <Link key={f.valor} href={`/mis-tiquetes?estado=${f.valor}`}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${estado === f.valor ? "bg-primario text-white" : "bg-white/70 text-suave"}`}>
            {f.texto}
          </Link>
        ))}
      </div>

      {filas.length === 0 && <Vacio>No hay tiquetes en esta lista.</Vacio>}

      <ul className="space-y-3">
        {filas.map((t) => <TarjetaTiquete key={t.id} t={t} foto={t.imagen_ruta ? fotos[t.imagen_ruta] : undefined} config={config} />)}
      </ul>
      <Paginacion total={count ?? 0} pagina={pagina} base="/mis-tiquetes" parametros={{ estado }} />
    </div>
  );
}
