import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { TARIFAS_POR_TIPO_PREDETERMINADAS, tarifasDesde, tarifasPorTipoDesde, type TarifasPorTipo } from "@/lib/facturas/comprobacion";

export type Configuracion = {
  fecha_filtro_precio: "entrada";
  vigencia_enlace_anticipo_horas: number;
  comprador_ve_toneladas_sin_precio: boolean;
  placa_obligatoria: boolean;
  meses_conservacion_fotos: number;
  /** Respaldo completo: avisar si pasan más de estos días sin uno (migración 0024). */
  dias_aviso_respaldo: number;
  /** Fecha ISO del último respaldo completo (la escribe la app). */
  ultimo_respaldo: string | null;
  /** Tarifas permitidas en las facturas de venta según su tipo (migración 0033; antes 0031 y 0026). */
  tarifas_factura: TarifasPorTipo;
  /** Usuarios de compradores de pruebas (migración 0019): no los ve el Consultor ni, en Saldos, la administradora. */
  compradores_ocultos_consultor: string[];
  /** Extractoras (id) que imprimen el año cortado: se completa con el año actual (migración 0035). */
  extractoras_anio_incompleto: string[];
  /** Nombres oficiales de los proveedores (migración 0038): el de cada tiquete nuevo se estandariza. */
  proveedores_oficiales: string[];
  /** Lectura reforzada (migración 0042): segunda lectura con un modelo más fuerte si dudó de un vital. */
  lectura_reforzada: { activa: boolean; extractoras: string[]; modelo: string };
  /** Extractoras (id) con doble pesaje: si Peso neto ≠ Total kilos se cobra Total kilos y va a «Revisar» (migración 0044). */
  extractoras_doble_pesaje: string[];
};

const PREDETERMINADA: Configuracion = {
  fecha_filtro_precio: "entrada",
  vigencia_enlace_anticipo_horas: 48,
  comprador_ve_toneladas_sin_precio: true,
  placa_obligatoria: true,
  meses_conservacion_fotos: 6,
  dias_aviso_respaldo: 15,
  ultimo_respaldo: null,
  tarifas_factura: TARIFAS_POR_TIPO_PREDETERMINADAS,
  compradores_ocultos_consultor: [],
  extractoras_anio_incompleto: [],
  proveedores_oficiales: [],
  lectura_reforzada: { activa: false, extractoras: [], modelo: "claude-sonnet-5-5" },
  extractoras_doble_pesaje: [],
};

/** Valores pendientes de decisión: viven en la tabla `configuracion`. */
export async function leerConfiguracion(): Promise<Configuracion> {
  const { data } = await supabaseAdmin().from("configuracion").select("clave, valor");
  const c = { ...PREDETERMINADA } as Record<string, unknown>;
  for (const fila of data ?? []) c[fila.clave] = fila.valor;
  // Tarifas por tipo de factura (0033); si no está, la lista única de 0031 o la de 0026.
  const anterior = c.tarifas_permitidas_factura ?? (c.tarifas_factura !== PREDETERMINADA.tarifas_factura ? c.tarifas_factura : undefined);
  // 0037 agregó Transporte en una fila nueva (la de 0033 queda de respaldo).
  c.tarifas_factura = tarifasPorTipoDesde(c.tarifas_por_tipo_factura_2 ?? c.tarifas_por_tipo_factura, anterior ? tarifasDesde(anterior) : undefined);
  return c as Configuracion;
}
