# Dados reais: inquérito aos delegados (papel → plataforma)

Os formulários em papel do **Inquérito aos Delegados** (Vice-Reitoria para os Assuntos Académicos e Apoio ao Estudante / GAE) foram fotografados, transcritos e importados. **As fotografias e as respostas não estão no repositório** (é público): ficam só em `PGAE/` e `dados-reais/`, ignorados pelo Git, e na base de dados.

## Como foi feito
1. Leitura de cada fotografia (2 por formulário) e transcrição para `dados-reais/extracao.jsonl`.
2. Normalização dos nomes de faculdade e curso (`dados-reais/normalizar.cjs`) para 4 faculdades e 7 cursos.
3. Importação com `db/importar-delegados.ts` (idempotente; recusa bases remotas sem `CONFIRMAR_PRODUCAO=SIM`).

## Regras aplicadas
- **Dados pessoais descartados:** nomes escritos por delegados no topo da folha e um número de telefone no campo de estudantes não foram guardados.
- **Folha repetida excluída:** 1 formulário (mesma turma e marcas que outro, com menos respostas).
- **Marcas a mais:** quando o delegado marcou mais opções do que o permitido (até 3) ou a caixa "Outras" sem texto, mantém-se o que está na folha.
- **Campos ilegíveis ou em branco** ficam em branco (ano, nº de estudantes). "Ano curricular" preenchido com o ano letivo (2026, 2026/27) conta como ano em branco.
- **Suposições a confirmar com o GAE:** *Gestão Comercial e Marketing* → Ciências Económicas e Empresariais; *Recursos Humanos* → Ciências Sociais e Desenvolvimento Humano; "Ciências Sociais / Organização e Gestão Empresarial" → Organização e Gestão de Empresas (CEE); um formulário sem identificação não é associável a nenhum curso.
- **Turmas declaradas:** criadas a partir de (curso, ano, nº de estudantes) distintos, com designação A, B, C… por ordem. É uma **inferência**: o GAE deve confirmar. Ficam com o código de acesso **desativado** (não servem para votar).
