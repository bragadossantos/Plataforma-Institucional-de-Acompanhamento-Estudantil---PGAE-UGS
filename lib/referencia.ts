import { randomInt } from "node:crypto";

const ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Referência curta e legível de uma votação ou inquérito, ex.: `VOT-7K9P`, `INQ-X4M2`. */
export function gerarReferencia(prefixo: "VOT" | "INQ"): string {
  let s = "";
  for (let i = 0; i < 4; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return `${prefixo}-${s}`;
}

export function normalizarReferencia(v: string): string {
  return v.trim().toUpperCase();
}
