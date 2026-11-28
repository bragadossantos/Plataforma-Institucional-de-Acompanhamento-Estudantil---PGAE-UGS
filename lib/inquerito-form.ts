import type { InqueritoCompleto, RespostaPergunta } from "./inqueritos-core.ts";

/** Converte os campos do formulário (p_<id>, o_<id>, t_<id>) nas respostas do inquérito. */
export function lerRespostas(form: FormData, inq: InqueritoCompleto): Record<number, RespostaPergunta> {
  const out: Record<number, RespostaPergunta> = {};
  for (const p of inq.perguntas) {
    if (p.tipo === "TEXTO") {
      out[p.id] = { texto: String(form.get(`t_${p.id}`) ?? "") };
    } else {
      out[p.id] = {
        opcoes: form.getAll(`p_${p.id}`).map((v) => Number(v)).filter((n) => Number.isInteger(n)),
        outra: String(form.get(`o_${p.id}`) ?? "") || null,
      };
    }
  }
  return out;
}
