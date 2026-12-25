import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import process from "node:process";

const PARAM = { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
const derivar = (senha: string, sal: Buffer) => new Promise<Buffer>((ok, erro) => scrypt(senha.normalize("NFKC"), sal, 32, PARAM, (e, k) => (e ? erro(e) : ok(k))));

export async function guardarSenha(senha: string) {
  const sal = randomBytes(16);
  return `s1$${sal.toString("base64url")}$${(await derivar(senha, sal)).toString("base64url")}`;
}
export async function conferirSenha(senha: string, guardada: string) {
  const [v, sal, hash] = guardada.split("$");
  if (v !== "s1" || !sal || !hash) return false;
  return iguais(await derivar(senha, Buffer.from(sal, "base64url")), Buffer.from(hash, "base64url"));
}

export function iguais(a: Buffer | string, b: Buffer | string) {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}
export const novoToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const resumo = (t: string) => createHash("sha256").update(t).digest("base64url");
export const novoId = (prefixo = "") => prefixo + Date.now().toString(36) + randomBytes(5).toString("hex");
export const assinatura = (texto: string, chave: string) => createHmac("sha256", chave).update(texto).digest("hex");

// ---------- segredos guardados no banco (tokens das integrações), sempre cifrados ----------

function chaveMestra() {
  const c = process.env.CHAVE_CIFRA;
  if (!c || c.length < 32) throw new Error("CHAVE_CIFRA ausente");
  return createHash("sha256").update(c).digest();
}
export function cifrar(texto: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chaveMestra(), iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), dados].map((x) => x.toString("base64url")).join(".");
}
export function decifrar(guardado: string) {
  const [iv, selo, dados] = guardado.split(".").map((x) => Buffer.from(x, "base64url"));
  const d = createDecipheriv("aes-256-gcm", chaveMestra(), iv);
  d.setAuthTag(selo);
  return Buffer.concat([d.update(dados), d.final()]).toString("utf8");
}
