// Perfis da demonstração. O único nome real é o do fundador da E-Company; os demais são fictícios.
import type { Usuario } from "./acesso";

export const USUARIOS: Usuario[] = [
  { id: "u-guilherme", nome: "Guilherme Henrique", papel: "admin", cargo: "Fundador da E‑Company", ficticio: false },
  { id: "u-especialista", nome: "Bianca Moraes", papel: "especialista", cargo: "Especialista de tráfego e CRM", lojas: ["casa-lume", "kairo", "atelie-bruma"], ficticio: true },
  { id: "u-marina", nome: "Marina Prado", papel: "dono", cargo: "Dona da Casa Lume", lojaId: "casa-lume", ficticio: true },
  { id: "u-pedro", nome: "Pedro Arruda", papel: "estoque", cargo: "Estoque da Casa Lume", lojaId: "casa-lume", ficticio: true },
  { id: "u-julia", nome: "Júlia Campos", papel: "atendimento", cargo: "Atendimento da Casa Lume", lojaId: "casa-lume", ficticio: true },
  { id: "u-contador", nome: "Ricardo Leme", papel: "contador", cargo: "Contador da Casa Lume", lojaId: "casa-lume", ficticio: true },
  { id: "u-caio", nome: "Caio Siqueira", papel: "dono", cargo: "Dono da Kairo Suplementos", lojaId: "kairo", ficticio: true },
  { id: "u-luiza", nome: "Luíza Fontes", papel: "dono", cargo: "Dona do Ateliê Bruma", lojaId: "atelie-bruma", ficticio: true },
  { id: "u-antonio", nome: "Antônio Bueno", papel: "dono", cargo: "Dono do Empório Serra Azul", lojaId: "emporio-serra", ficticio: true },
];

export const usuario = (id: string) => USUARIOS.find((u) => u.id === id);
