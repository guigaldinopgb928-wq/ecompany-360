import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../api/assistente";

const URL_API = "https://painel.exemplo.test/api/assistente";

function pedido(corpo: string, cabecalhos: Record<string, string> = {}) {
  return new Request(URL_API, { method: "POST", body: corpo, headers: { "content-type": "application/json", ...cabecalhos } });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("função do assistente", () => {
  it("fica desligada (503) sem a chave da IA", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const r = await POST(pedido(JSON.stringify({ pergunta: "Como estão as vendas?" })));
    expect(r.status).toBe(503);
  });

  it("recusa outra origem, corpo grande e pergunta vazia antes de chamar a IA", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "chave-de-teste-que-nunca-chega-a-ser-usada");
    const fetchFalso = vi.spyOn(globalThis, "fetch");
    expect((await POST(pedido("{}", { origin: "https://outro-site.test" }))).status).toBe(403);
    expect((await POST(pedido("{}", { origin: "null" }))).status).toBe(403);
    expect((await POST(pedido("x".repeat(30_000)))).status).toBe(413);
    expect((await POST(pedido("não é json"))).status).toBe(400);
    expect((await POST(pedido(JSON.stringify({ pergunta: "   " })))).status).toBe(400);
    expect(fetchFalso).not.toHaveBeenCalled();
    fetchFalso.mockRestore();
  });
});
