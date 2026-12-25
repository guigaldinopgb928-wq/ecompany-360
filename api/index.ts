// Porta de entrada da API na Vercel: /api/qualquer-coisa cai aqui (ver rewrites em vercel.json).
import { atender } from "../servidor/rotas.js";

export const GET = atender;
export const POST = atender;
