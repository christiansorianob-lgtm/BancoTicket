import Link from "next/link";
import { leerConfiguracion } from "@/lib/config";
import { FileSpreadsheet, Image as ImageIcon } from "lucide-react";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { urlsFotos } from "@/lib/fotos";
import { fechaHora } from "@/lib/fechas";
import { formatoPesos, formatoToneladas } from "@/lib/numeros";
import { Vacio } from "@/components/ui";
import { filtrosDesde, ordenDesde, paginaInforme, totalesInforme, type ColumnaOrden, type Orden } from "@/lib/informes/consulta";
import { Paginacion } from "@/components/paginacion";
import { leerParametros, paginaDesde } from "@/lib/paginacion";
import { EditarFila } from "./editar-fila";
import { EliminarFila } from "./eliminar-fila";
import { EnviarFoto } from "@/components/enviar-tiquete";
import { SelectorReporte } from "./selector";

/**
 * Encabezado que ordena la tabla (decisión del usuario 2026-11-29): primer toque ascendente (▲), el
 * siguiente descendente (▼). Conserva los filtros y vuelve a la página 1.
 */
function Encabezado({ col, texto, derecha = false, orden, base, filtros, por }: {
  col: ColumnaOrden; texto: string; derecha?: boolean; orden: Orden; base: string; filtros: [string, string][]; por: number;
}) {
  const activo = orden?.col === col;
  const asc = activo ? !orden.asc : true;
  const q = new URLSearchParams([...filtros, ["orden", col], ["dir", asc ? "asc" : "desc"], ...(por !== 10 ? [["por", String(por)] as [string, string]] : [])]);
  return (
    <th className={`p-3 ${derecha ? "text-right" : ""}`} aria-sort={activo ? (orden.asc ? "ascending" : "descending") : undefined}>
      <Link href={`${base}?${q}`} className={`inline-flex items-center gap-1 hover:underline ${activo ? "text-amber-300" : ""}`} title={`Ordenar por ${texto.toLowerCase()}`}>
        {texto}<span aria-hidden className={activo ? "" : "opacity-50"}>{activo ? (orden.asc ? "▲" : "▼") : "↕"}</span>
      </Link>
    </th>
  );
}

/**
 * Reporte de tiquetes aprobados: filtros, tabla y exportación a Excel con los mismos filtros.
 * `base`: ruta de la página («/admin/reportes» o «/consulta/reportes»). `soloLectura` (Consultor):
 * sin los íconos de editar y eliminar; la foto sí se ve.
 */
export async function ReporteTiquetes({ sp, base, soloLectura = false }: {
  sp: Record<string, string | string[] | undefined>; base: string; soloLectura?: boolean;
}) {
  const leer = leerParametros(sp);
  const f = filtrosDesde(leer);
  const orden = ordenDesde(leer);
  const pagina = paginaDesde(leer);
  // El orden viaja en la dirección junto con los filtros (paginación, filtrar y Excel lo conservan).
  const paramsOrden = orden ? { orden: orden.col, dir: orden.asc ? "asc" : "desc" } : {};
  const supabase = await supabaseServidor();
  const proveedoresOficiales = soloLectura ? [] : (await leerConfiguracion()).proveedores_oficiales;

  // Solo la página que se ve (de a 10); los totales son de todo el filtro (los suma la base).
  const [{ filas, total: cantidad, error }, totales, { data: compradores }, { data: extractoras }, { data: conProveedor }] = await Promise.all([
    paginaInforme(supabase, f, pagina.desde, pagina.hasta, orden),
    totalesInforme(supabase, f),
    supabase.from("perfiles").select("id, nombre").eq("rol", "comprador").order("nombre"),
    supabase.from("extractoras").select("id, nombre").order("nombre"),
    supabase.from("tiquetes").select("proveedor").eq("estado", "vigente").not("proveedor", "is", null).limit(10000),
  ]);
  // Enlaces firmados (30 min) a las fotos de las filas de esta página.
  const fotos = await urlsFotos(filas.map((t) => t.imagen_ruta));
  // Enlace de 7 días para enviar la foto por WhatsApp (solo administración).
  const fotosEnlace = soloLectura ? {} : await urlsFotos(filas.map((t) => t.imagen_ruta), 60 * 60 * 24 * 7);
  const proveedores = [...new Set((conProveedor ?? []).map((p) => p.proveedor as string))].sort((a, b) => a.localeCompare(b, "es"));

  const { toneladas, total, sinPrecio } = totales;
  const hayFiltros = Object.values(f).some(Boolean);
  const filtrosActivos = Object.entries(f).filter(([, v]) => v) as [string, string][];
  const enc = { orden, base, filtros: filtrosActivos, por: pagina.por };
  const exportar = `/api/exportar/tiquetes?${new URLSearchParams([...filtrosActivos, ...Object.entries(paramsOrden)])}`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="titulo">Reportes</h1>
        <a href={exportar} className="boton-primario" download>
          <FileSpreadsheet className="size-5" aria-hidden /> Exportar a Excel
        </a>
      </div>

      <SelectorReporte actual="tiquetes" base={base} />

      <form className="tarjeta grid gap-3 sm:grid-cols-2 lg:grid-cols-4" method="get">
        {orden && <><input type="hidden" name="orden" value={orden.col} /><input type="hidden" name="dir" value={orden.asc ? "asc" : "desc"} /></>}
        <label><span className="etiqueta">Desde (fecha de entrada)</span><input type="date" name="desde" defaultValue={f.desde} className="campo" /></label>
        <label><span className="etiqueta">Hasta</span><input type="date" name="hasta" defaultValue={f.hasta} className="campo" /></label>
        <label><span className="etiqueta">Comprador</span>
          <select name="comprador" defaultValue={f.comprador} className="campo"><option value="">Todos</option>{compradores?.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        </label>
        <label><span className="etiqueta">Extractora</span>
          <select name="extractora" defaultValue={f.extractora} className="campo"><option value="">Todas</option>{extractoras?.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select>
        </label>
        <label className="lg:col-span-2"><span className="etiqueta">Proveedor</span>
          <select name="proveedor" defaultValue={f.proveedor} className="campo"><option value="">Todos</option>{proveedores.map((p) => <option key={p} value={p}>{p}</option>)}</select>
        </label>
        <label><span className="etiqueta">N° de tiquete</span><input name="numero" defaultValue={f.numero} className="campo" placeholder="Todo o parte del número" /></label>
        <div className="flex items-end gap-2">
          <button className="boton-primario flex-1">Filtrar</button>
          {hayFiltros && <Link href={base} className="boton-secundario">Limpiar</Link>}
        </div>
        <p className="text-xs text-suave sm:col-span-2 lg:col-span-4">
          Tiquetes aprobados vigentes. La tabla muestra de a 10; los totales y «Exportar a Excel» incluyen todos los tiquetes del filtro.
        </p>
      </form>

      {error && <Vacio>No se pudo cargar el reporte: {error}</Vacio>}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="tarjeta"><p className="text-sm text-suave">Tiquetes</p><p className="text-lg font-black sm:text-2xl text-profundo">{totales.tiquetes.toLocaleString("es-CO")}</p></div>
        <div className="tarjeta"><p className="text-sm text-suave">Peso neto</p><p className="text-lg font-black sm:text-2xl text-profundo">{formatoToneladas(toneladas)}</p></div>
        <div className="tarjeta"><p className="text-sm text-suave">Precio total</p><p className="text-lg font-black sm:text-2xl text-ok">{formatoPesos(total)}</p></div>
        <div className="tarjeta"><p className="text-sm text-suave">Sin precio</p><p className={`text-lg font-black sm:text-2xl ${sinPrecio ? "text-alerta" : "text-profundo"}`}>{sinPrecio}</p></div>
      </section>

      {cantidad === 0 ? <Vacio>No hay tiquetes con estos filtros.</Vacio> : (
        <div className="space-y-3">
        <div className="tarjeta overflow-x-auto p-0">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-profundo text-left text-white">
              <tr>
                <Encabezado {...enc} col="comprador" texto="Comprador" /><Encabezado {...enc} col="extractora" texto="Extractora" /><Encabezado {...enc} col="proveedor" texto="Proveedor" /><Encabezado {...enc} col="fecha" texto="Fecha" />
                <Encabezado {...enc} col="numero" texto="N° Tiquete" /><Encabezado {...enc} col="peso" texto="Peso neto" derecha /><Encabezado {...enc} col="precio" texto="Precio / t" derecha /><Encabezado {...enc} col="total" texto="Precio total" derecha /><th className="p-3 text-center">{soloLectura ? "Foto" : "Acciones"}</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((t, i) => (
                <tr key={t.id} className={`border-t border-borde/60 ${i % 2 ? "bg-primario-suave/40" : ""}`}>
                  <td className="p-3">{t.comprador}</td>
                  <td className="p-3">{t.extractora}</td>
                  <td className="p-3 font-semibold text-profundo">{t.proveedor ?? "—"}</td>
                  <td className="p-3 whitespace-nowrap">{fechaHora(t.fecha_entrada)}</td>
                  <td className="p-3 font-semibold">{t.numero}</td>
                  <td className="p-3 text-right whitespace-nowrap">{formatoToneladas(t.peso_neto_t)}</td>
                  <td className="p-3 text-right whitespace-nowrap">{t.precio_tonelada == null ? <span className="font-semibold text-alerta">Sin precio</span> : formatoPesos(t.precio_tonelada)}</td>
                  <td className="p-3 text-right whitespace-nowrap font-semibold">{t.valor == null ? "—" : formatoPesos(t.valor)}</td>
                  <td className="p-2 text-center whitespace-nowrap">
                    {!soloLectura && <>
                      <EditarFila t={t} foto={t.imagen_ruta ? fotos[t.imagen_ruta] : undefined} extractoras={extractoras ?? []} compradores={compradores ?? []} proveedores={proveedoresOficiales} />
                      <EliminarFila t={t} />
                    </>}
                    {t.imagen_ruta && fotos[t.imagen_ruta] ? (
                      <a href={fotos[t.imagen_ruta]} target="_blank" rel="noopener noreferrer" title={`Ver foto del tiquete ${t.numero}`}
                        className="inline-flex size-9 items-center justify-center rounded-lg text-primario hover:bg-primario-suave">
                        <ImageIcon className="size-5" aria-label={`Ver foto del tiquete ${t.numero}`} />
                      </a>
                    ) : null}
                    {!soloLectura && t.imagen_ruta && fotos[t.imagen_ruta] && (
                      <EnviarFoto compacto celular={t.comprador_celular} numero={t.numero} foto={fotos[t.imagen_ruta]} fotoEnlace={fotosEnlace[t.imagen_ruta]} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-profundo bg-primario-suave font-bold text-profundo">
                <td className="p-3" colSpan={5}>TOTAL DEL FILTRO ({totales.tiquetes.toLocaleString("es-CO")} tiquete{totales.tiquetes === 1 ? "" : "s"})</td>
                <td className="p-3 text-right whitespace-nowrap">{formatoToneladas(toneladas)}</td>
                <td className="p-3" />
                <td className="p-3 text-right whitespace-nowrap">{formatoPesos(total)}</td>
                <td className="p-3" />
              </tr>
            </tfoot>
          </table>
        </div>
        <Paginacion total={cantidad} pagina={pagina} base={base} parametros={Object.fromEntries([...filtrosActivos, ...Object.entries(paramsOrden)])} />
        </div>
      )}
    </>
  );
}
