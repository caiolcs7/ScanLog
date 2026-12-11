/**
 * Ponte no PC (programa pequeno em PowerShell, em /etiquetas/ponte/): recebe
 * os comandos da etiqueta e manda direto para a impressora, sem driver.
 * O navegador só fala com ela no próprio computador (127.0.0.1).
 */
export const PONTE = 'http://127.0.0.1:9123';

export type Status = { ok: true; impressoras: string[] } | { ok: false };

export async function status(): Promise<Status> {
  try {
    const r = await fetch(`${PONTE}/status`, {
      signal: AbortSignal.timeout(2500),
    });
    const j = (await r.json()) as { impressoras?: string[] };
    return { ok: true, impressoras: j.impressoras ?? [] };
  } catch {
    return { ok: false };
  }
}

export async function imprimir(impressora: string, comandos: string) {
  const bytes = new TextEncoder().encode(comandos);
  const r = await fetch(
    `${PONTE}/imprimir?impressora=${encodeURIComponent(impressora)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes,
      signal: AbortSignal.timeout(20000),
    },
  );
  const j = (await r.json().catch(() => ({}))) as {
    ok?: boolean;
    erro?: string;
    bytes?: number;
  };
  if (!r.ok || !j.ok) throw new Error(j.erro || 'A impressora não respondeu.');
  return j.bytes ?? bytes.length;
}

/** Sem a ponte: baixa o arquivo para enviar à impressora por outro caminho. */
export function baixar(comandos: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([comandos], { type: 'text/plain' }));
  a.download = `etiquetas-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
