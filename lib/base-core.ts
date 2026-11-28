// Visão geral da estrutura para o GAE: faculdades, cursos, turmas, estudantes estimados e delegados.
import type { Sql } from "postgres";

export type LinhaFaculdade = { id: number; sigla: string; nome: string; cursos: number; turmas: number; estudantes: number; delegados: number };
export type LinhaCurso = {
  cursoId: number;
  faculdade: string;
  curso: string;
  turmas: number;
  estudantes: number;
  delegados: number;
  turmasSemDelegado: number;
  /** formulários de inquérito (delegados) que declaram este curso */
  declaracoes: number;
  /** nº de turmas distintas declaradas (ano + nº de estudantes) nesses formulários */
  turmasDeclaradas: number;
  /** estudantes somados dessas turmas declaradas, sem contar repetições */
  estudantesDeclarados: number;
};

const LIDERANCA = ["DELEGADO", "SUBDELEGADO", "SECRETARIO"];

export async function visaoGeral(sql: Sql) {
  const faculdades = await sql<LinhaFaculdade[]>`
    SELECT f.id, f.sigla, f.nome,
      (SELECT COUNT(*)::int FROM cursos c WHERE c.faculdade_id = f.id AND c.ativo) AS cursos,
      (SELECT COUNT(*)::int FROM turmas t JOIN cursos c ON c.id = t.curso_id WHERE c.faculdade_id = f.id) AS turmas,
      (SELECT COALESCE(SUM(t.total_estimado_alunos), 0)::int FROM turmas t JOIN cursos c ON c.id = t.curso_id WHERE c.faculdade_id = f.id) AS estudantes,
      (SELECT COUNT(*)::int FROM utilizadores u JOIN turmas t ON t.id = u.turma_id JOIN cursos c ON c.id = t.curso_id
         WHERE c.faculdade_id = f.id AND u.ativo AND u.role = 'DELEGADO') AS delegados
    FROM faculdades f WHERE f.ativa ORDER BY f.sigla`;

  const cursos = await sql`
    SELECT c.id AS curso_id, f.sigla AS faculdade, c.nome AS curso,
      (SELECT COUNT(*)::int FROM turmas t WHERE t.curso_id = c.id) AS turmas,
      (SELECT COALESCE(SUM(t.total_estimado_alunos), 0)::int FROM turmas t WHERE t.curso_id = c.id) AS estudantes,
      (SELECT COUNT(*)::int FROM utilizadores u JOIN turmas t ON t.id = u.turma_id WHERE t.curso_id = c.id AND u.ativo AND u.role = 'DELEGADO') AS delegados,
      (SELECT COUNT(*)::int FROM turmas t WHERE t.curso_id = c.id
         AND NOT EXISTS (SELECT 1 FROM utilizadores u WHERE u.turma_id = t.id AND u.ativo AND u.role = 'DELEGADO')) AS turmas_sem_delegado,
      (SELECT COUNT(*)::int FROM inquerito_respostas r WHERE r.curso_id = c.id) AS declaracoes,
      (SELECT COUNT(*)::int FROM (SELECT DISTINCT r.ano_curricular, r.estudantes_estimados FROM inquerito_respostas r
         WHERE r.curso_id = c.id AND r.estudantes_estimados IS NOT NULL) d) AS turmas_declaradas,
      (SELECT COALESCE(SUM(d.est), 0)::int FROM (SELECT DISTINCT r.ano_curricular, r.estudantes_estimados AS est FROM inquerito_respostas r
         WHERE r.curso_id = c.id AND r.estudantes_estimados IS NOT NULL) d) AS estudantes_declarados
    FROM cursos c JOIN faculdades f ON f.id = c.faculdade_id WHERE c.ativo AND f.ativa
    ORDER BY f.sigla, c.nome`;

  const [totais] = await sql`
    SELECT (SELECT COUNT(*)::int FROM turmas) AS turmas,
           (SELECT COALESCE(SUM(total_estimado_alunos), 0)::int FROM turmas) AS estudantes,
           (SELECT COUNT(*)::int FROM utilizadores WHERE ativo AND role = ANY(${LIDERANCA})) AS lideranca,
           (SELECT COUNT(*)::int FROM docentes WHERE ativo) AS docentes`;

  return {
    faculdades,
    cursos: cursos.map((c) => ({
      cursoId: c.curso_id, faculdade: c.faculdade, curso: c.curso, turmas: c.turmas, estudantes: c.estudantes, delegados: c.delegados,
      turmasSemDelegado: c.turmas_sem_delegado, declaracoes: c.declaracoes, turmasDeclaradas: c.turmas_declaradas,
      estudantesDeclarados: c.estudantes_declarados,
    })) as LinhaCurso[],
    totais: totais as { turmas: number; estudantes: number; lideranca: number; docentes: number },
  };
}
