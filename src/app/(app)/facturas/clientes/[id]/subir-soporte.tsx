"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Paperclip } from "lucide-react";
import { Mensaje } from "@/components/ui";

/**
 * «Subir soporte» para un abono vigente que no tiene (decisión del usuario 2026-12-10). Foto o PDF de
 * máximo 4 MB; aviso Sí / No antes de guardar. Una vez puesto, el soporte no se cambia.
 */
export function SubirSoporteAbono({ id, descripcion }: { id: string; descripcion: string }) {
  const router = useRouter();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  return (
    <div className="w-full space-y-2">
      <label className="boton-secundario min-h-9 cursor-pointer text-sm">
        <Paperclip className="size-4" aria-hidden /> Subir soporte
        <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden"
          onChange={(e) => {
            setError(null);
            const f = e.target.files?.[0] ?? null;
            e.target.value = "";
            if (f && f.size > 4 * 1024 * 1024) return setError("El soporte pesa más de 4 MB.");
            setArchivo(f);
          }} />
      </label>
      {archivo && (
        <div className="space-y-2 rounded-xl border-2 border-alerta bg-alerta-suave p-3 text-sm" role="alertdialog" aria-label="Confirmar soporte">
          <p className="flex items-start gap-2 font-semibold text-profundo">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-alerta" aria-hidden />
            <span>¿Adjuntar «{archivo.name}» como soporte del {descripcion}? Una vez puesto, no se puede cambiar.</span>
          </p>
          <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
            <button type="button" className="boton-primario" disabled={guardando}
              onClick={() => iniciar(async () => {
                const form = new FormData();
                form.set("id", id);
                form.set("soporte", archivo);
                const r = await fetch("/api/facturas/abono/soporte", { method: "POST", body: form });
                const json = await r.json().catch(() => ({}));
                setArchivo(null);
                if (!r.ok) return setError(json.error ?? "No se pudo guardar el soporte");
                router.refresh();
              })}>{guardando ? "Guardando…" : "Sí, adjuntar"}</button>
            <button type="button" className="boton-secundario" disabled={guardando} onClick={() => setArchivo(null)}>No</button>
          </div>
        </div>
      )}
      {error && <Mensaje tono="error">{error}</Mensaje>}
    </div>
  );
}
