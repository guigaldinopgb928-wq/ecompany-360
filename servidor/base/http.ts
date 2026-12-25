export class Erro extends Error {
  constructor(
    public status: number,
    mensagem: string,
    public codigo?: string,
  ) {
    super(mensagem);
  }
}

export function json(corpo: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
}

export async function corpoJson<T = Record<string, any>>(req: Request, limite = 1_000_000): Promise<T> {
  const texto = await req.text();
  if (texto.length > limite) throw new Erro(413, "Pedido grande demais.");
  try {
    const v = JSON.parse(texto || "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) throw 0;
    return v as T;
  } catch {
    throw new Erro(400, "Pedido inválido.");
  }
}

export const ipDe = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";

/** Mudança só entra se vier do próprio painel: barra formulário e script de outros sites. */
export function exigirMesmaOrigem(req: Request) {
  const origem = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  let ok = false;
  try {
    ok = Boolean(origem) && new URL(origem!).host === host;
  } catch {
    ok = false;
  }
  if (!ok) throw new Erro(403, "Origem não permitida.");
}

export const texto = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function responderErro(e: unknown) {
  if (e instanceof Erro) return json({ erro: e.message, codigo: e.codigo }, e.status);
  const m = e instanceof Error ? e.message : String(e);
  if (m === "banco-desligado") return json({ erro: "O banco de dados ainda não está ligado.", codigo: "sem-banco" }, 503);
  console.error("[erro]", m); // sem dados pessoais: só a mensagem
  return json({ erro: "Algo deu errado no servidor. Tente de novo." }, 500);
}
