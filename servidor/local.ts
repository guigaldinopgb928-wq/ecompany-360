// Servidor para o computador: a mesma API da nuvem mais a tela já montada (npm run build antes).
//   BANCO_LOCAL=./.banco npm run servidor

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import process from "node:process";
import { Readable } from "node:stream";

process.env.BANCO_LOCAL ??= "memoria";
process.env.CHAVE_CIFRA ??= "chave-so-para-o-computador-de-quem-desenvolve";
process.env.CODIGO_PRIMEIRO_ACESSO ??= "codigo-local";
const porta = Number(process.env.PORTA ?? 4710);
process.env.ENDERECO_PAINEL ??= `http://localhost:${porta}`;
const { atender } = await import("./rotas.js");


const TIPOS: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".png": "image/png" };

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) {
    const partes: Buffer[] = [];
    for await (const p of req) partes.push(p as Buffer);
    const r = await atender(new Request(url, { method: req.method, headers: req.headers as Record<string, string>, body: ["GET", "HEAD"].includes(req.method!) ? undefined : Buffer.concat(partes) }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return void (r.body ? Readable.fromWeb(r.body as any).pipe(res) : res.end());
  }
  const pedido = normalize(join("dist", decodeURIComponent(url.pathname)));
  const arq = pedido.startsWith("dist") && existsSync(pedido) && statSync(pedido).isFile() ? pedido : "dist/index.html";
  res.writeHead(200, { "content-type": TIPOS[extname(arq)] ?? "application/octet-stream" });
  createReadStream(arq).pipe(res);
}).listen(porta, "127.0.0.1", () => console.log(`E-Company 360 em http://localhost:${porta}`));
